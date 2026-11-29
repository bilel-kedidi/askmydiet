module Api
  module V1
    # POST multipart: `photo` (JPEG/PNG/WebP, max 5 MB) and/or `description`. Returns an editable estimate; saves no meal.
    # With `background=1` it answers 202 at once and the estimate is read from GET /ai_requests/:id.
    class MealEstimatesController < BaseController
      include BackgroundAi

      def create
        photo = params[:photo]
        description = params[:description].to_s.strip.first(1000).presence
        return render_error("validation_failed", "Add a photo or a description", status: :unprocessable_content) if photo.blank? && description.blank?

        image = read_image(photo) if photo.present?
        return if performed?

        Coach::RateLimiter.new(current_user).check_estimate!
        if background?
          return start_in_background("meal_estimate") { { description: description, blob_id: image && upload_photo(image).id }.compact }
        end

        result = MealEstimator.new(current_user, llm: Coach::LlmClient.new).call(description: description, image: image)

        render json: { estimate: result.to_h, photo_signed_id: image && store_photo(image) }
      rescue Coach::RateLimited => e
        response.headers["Retry-After"] = e.retry_after.to_s
        render_error("rate_limited", "You've reached today's estimate limit. You can still enter calories yourself.",
                     details: { reason: e.reason, retry_after: e.retry_after, upgrade: e.upgrade }, status: :too_many_requests)
      rescue MealEstimator::NotFood => e
        render_error("not_food", e.message, status: :unprocessable_content)
      rescue MealEstimator::Unavailable => e
        render_error("estimate_unavailable", e.message, status: :service_unavailable)
      rescue Anthropic::Errors::APIError, Coach::LlmError => e
        Rails.logger.error("Meal estimate failed: #{e.class}: #{e.message}")
        render_error("estimate_unavailable", "Estimates are unavailable right now. Please enter the calories yourself.", status: :service_unavailable)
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

      # Kept private until the meal is saved; unattached blobs are purged by PurgeUnattachedBlobsJob.
      def store_photo(image) = upload_photo(image).signed_id(purpose: :meal_photo, expires_in: 1.day)

      def upload_photo(image)
        ActiveStorage::Blob.create_and_upload!(io: StringIO.new(image[:data]), filename: "meal.#{image[:media_type].split('/').last}",
                                               content_type: image[:media_type], identify: false,
                                               metadata: { "user_id" => current_user.id })
      end
    end
  end
end
