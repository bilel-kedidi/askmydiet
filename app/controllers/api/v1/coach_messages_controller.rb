module Api
  module V1
    # Sending a message returns at once; the reply is written by CoachReplyJob and the app polls GET /coach/messages/:id
    # until its status is no longer "streaming".
    class CoachMessagesController < BaseController
      MAX_LENGTH = 2000
      PHOTO_ONLY_TEXT = "📷".freeze

      def create
        text = params[:message].to_s.strip
        image = read_image(params[:photo]) if params[:photo].present?
        return if performed?
        return render_error("validation_failed", "Message can't be blank", status: :unprocessable_content) if text.blank? && image.nil?
        return render_error("validation_failed", "Message is too long", status: :unprocessable_content) if text.length > MAX_LENGTH

        begin
          Coach::RateLimiter.new(current_user).check!
        rescue Coach::RateLimited => e
          response.headers["Retry-After"] = e.retry_after.to_s
          return render_error("rate_limited", "You've reached today's coach limit. Try again later.",
                              details: { reason: e.reason, retry_after: e.retry_after, upgrade: e.upgrade }, status: :too_many_requests)
        end

        conversation = Conversation.for(current_user, params[:conversation_id])
        text = PHOTO_ONLY_TEXT if text.blank?
        conversation.name_from!(text)
        if conversation.messages.streaming_now.exists?
          return render_error("reply_in_progress", "The coach is still answering your last message", status: :conflict)
        end

        user_message, reply = nil
        Message.transaction do
          user_message = conversation.messages.new(role: "user", content: text)
          user_message.photo.attach(io: StringIO.new(image[:data]), filename: "coach.#{image[:media_type].split('/').last}", content_type: image[:media_type], identify: false) if image
          user_message.save!
          reply = conversation.messages.create!(role: "assistant", content: "", status: "streaming")
        end
        CoachReplyJob.perform_later(conversation.id, user_message.id, reply.id)

        render json: { message: MessageResource.new(user_message).to_h, reply: MessageResource.new(reply).to_h }, status: :accepted
      end

      # The picture a user sent, streamed back to its owner only.
      def photo
        message = Message.joins(:conversation).where(conversations: { user_id: current_user.id }).find(params[:id])
        raise ActiveRecord::RecordNotFound unless message.photo?

        response.headers["Cache-Control"] = "private, max-age=3600"
        send_data message.photo.download, type: message.photo.content_type, disposition: "inline"
      end

      # Poll target: the reply's current text, tool actions, status and (once complete) plan suggestions.
      def show
        message = Message.joins(:conversation).where(conversations: { user_id: current_user.id }).find(params[:id])
        render_resource MessageResource, message
      end

      private

      def read_image(file)
        return bad_photo("The photo upload was invalid") unless file.respond_to?(:tempfile)
        return bad_photo("The photo is too large (max 5 MB)") if file.size > MealLog::MAX_PHOTO_BYTES

        data = file.tempfile.binmode.read
        type = Marcel::MimeType.for(StringIO.new(data))
        return bad_photo("Use a JPEG, PNG or WebP photo") unless MealLog::PHOTO_TYPES.include?(type)

        { data: data, media_type: type }
      end

      def bad_photo(message)
        render_error("invalid_photo", message, status: :unprocessable_content)
        nil
      end
    end
  end
end
