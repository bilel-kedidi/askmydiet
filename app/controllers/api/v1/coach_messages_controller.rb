module Api
  module V1
    # Sending a message returns at once; the reply is written by CoachReplyJob and the app polls GET /coach/messages/:id
    # until its status is no longer "streaming".
    class CoachMessagesController < BaseController
      MAX_LENGTH = 2000

      def create
        text = params[:message].to_s.strip
        return render_error("validation_failed", "Message can't be blank", status: :unprocessable_content) if text.blank?
        return render_error("validation_failed", "Message is too long", status: :unprocessable_content) if text.length > MAX_LENGTH

        begin
          Coach::RateLimiter.new(current_user).check!
        rescue Coach::RateLimited => e
          response.headers["Retry-After"] = e.retry_after.to_s
          return render_error("rate_limited", "You've reached today's coach limit. Try again later.",
                              details: { reason: e.reason, retry_after: e.retry_after, upgrade: e.upgrade }, status: :too_many_requests)
        end

        conversation = Conversation.for(current_user, params[:conversation_id])
        conversation.name_from!(text)
        if conversation.messages.streaming_now.exists?
          return render_error("reply_in_progress", "The coach is still answering your last message", status: :conflict)
        end

        user_message, reply = nil
        Message.transaction do
          user_message = conversation.messages.create!(role: "user", content: text)
          reply = conversation.messages.create!(role: "assistant", content: "", status: "streaming")
        end
        CoachReplyJob.perform_later(conversation.id, user_message.id, reply.id)

        render json: { message: MessageResource.new(user_message).to_h, reply: MessageResource.new(reply).to_h }, status: :accepted
      end

      # Poll target: the reply's current text, tool actions, status and (once complete) plan suggestions.
      def show
        message = Message.joins(:conversation).where(conversations: { user_id: current_user.id }).find(params[:id])
        render_resource MessageResource, message
      end
    end
  end
end
