# Produces a coach reply off the web request. The controller saves the user's message and a "streaming" placeholder
# assistant message; this job fills the placeholder in as the model streams (the app polls it), then completes it.
#
# One reply at a time per conversation. Deliberately not retried: tools can already have logged a meal, and running
# the turn twice would log it twice. A failure marks the placeholder "failed" and the user can simply resend.
class CoachReplyJob < ApplicationJob
  queue_as :coach_replies # its own worker (config/queue.yml): a user is waiting on screen

  limits_concurrency to: 1, key: ->(conversation_id, *) { conversation_id }, duration: 3.minutes

  WRITE_EVERY = 0.3 # seconds between saving partial text

  def perform(conversation_id, user_message_id, assistant_message_id, llm: Coach::LlmClient.new)
    conversation = Conversation.find_by(id: conversation_id) or return
    user_message = conversation.messages.find_by(id: user_message_id, role: "user")
    placeholder = conversation.messages.find_by(id: assistant_message_id, role: "assistant")
    return unless user_message && placeholder&.streaming? # already handled, deleted, or timed out

    I18n.with_locale(conversation.user.locale) { stream_reply(conversation, user_message, placeholder, llm) }
  rescue StandardError => e
    Rails.logger.error("Coach reply failed: #{e.class}: #{e.message}")
    placeholder&.update_columns(status: "failed", error_code: "coach_unavailable", updated_at: Time.current)
  end

  private

  def stream_reply(conversation, user_message, placeholder, llm)
    buffer = +""
    events = []
    last_write = 0.0

    Coach::Chat.new(user: conversation.user, conversation: conversation, llm: llm)
               .respond(user_message, assistant: placeholder) do |type, payload|
      next unless %i[delta tool reset].include?(type) # e.g. :proposal arrives after the final save: never write over it

      case type
      when :delta
        buffer << payload[:text]
        events_changed = false
      when :reset
        buffer = +payload[:text]
        events_changed = true
      when :tool
        events << payload
        events_changed = true
      end

      now = Process.clock_gettime(Process::CLOCK_MONOTONIC)
      next unless events_changed || now - last_write >= WRITE_EVERY

      last_write = now
      # Guarded: only while still streaming, so a late partial write can never overwrite the completed reply.
      Message.where(id: placeholder.id, status: "streaming").update_all(content: buffer, tool_events: events, updated_at: Time.current)
    end
  end
end
