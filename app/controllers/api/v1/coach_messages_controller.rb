module Api
  module V1
    # Streams the coach's reply as Server-Sent Events:
    #   event: delta     data: {"text": "..."}
    #   event: tool      data: {"name": "log_meal", "summary": "Logged lunch: ..."}
    #   event: proposal  data: {"id": "...", "summary": "..."}
    #   event: done      data: <message>
    #   event: error     data: {"code": "...", "message": "..."}
    class CoachMessagesController < BaseController
      include ActionController::Live

      MAX_LENGTH = 2000

      def create
        text = params[:message].to_s.strip
        return render_error("validation_failed", "Message can't be blank", status: :unprocessable_content) if text.blank?
        return render_error("validation_failed", "Message is too long", status: :unprocessable_content) if text.length > MAX_LENGTH

        begin
          Coach::RateLimiter.new(current_user).check!
        rescue Coach::RateLimited => e
          response.headers["Retry-After"] = e.retry_after.to_s
          return render_error("rate_limited", "You've reached today's coach limit. Try again later.", details: { reason: e.reason, retry_after: e.retry_after, upgrade: e.upgrade }, status: :too_many_requests)
        end

        stream_reply(text)
      end

      private

      # Everything after the first byte is streamed, so failures become SSE `error` events, not HTTP errors.
      def stream_reply(text)
        response.headers["Content-Type"] = "text/event-stream"
        response.headers["Cache-Control"] = "no-cache"
        response.headers["X-Accel-Buffering"] = "no"

        conversation = Conversation.current_for(current_user)
        message = Coach::Chat.new(user: current_user, conversation: conversation, llm: llm).reply(text) do |type, payload|
          send_event(type, payload)
        end
        send_event(:done, JSON.parse(MessageResource.new(message.reload).serialize))
      rescue ActionController::Live::ClientDisconnected, IOError
        nil
      rescue StandardError => e
        Rails.logger.error("Coach chat failed: #{e.class}: #{e.message}")
        send_event(:error, code: "coach_unavailable", message: "The coach is unavailable right now. Please try again.")
      ensure
        response.stream.close
      end

      def llm = Coach::LlmClient.new

      def send_event(type, payload)
        response.stream.write("event: #{type}\ndata: #{payload.to_json}\n\n")
      end
    end
  end
end
