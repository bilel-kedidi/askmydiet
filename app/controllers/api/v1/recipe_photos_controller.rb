module Api
  module V1
    # The user's own photo of a recipe. POST multipart `photo` (JPEG/PNG/WebP, max 5 MB) replaces any earlier one.
    # Behind the :recipe_catalog flag (404 when it is off). Photos are private and only streamed back to their owner.
    class RecipePhotosController < BaseController
      include PrivatePhotoStreaming

      before_action { render_error("not_found", "Resource not found", status: :not_found) unless Features.enabled?(:recipe_catalog, current_user) }
      before_action :set_recipe

      def create
        file = params[:photo]
        return render_error("invalid_photo", "Add a photo", status: :unprocessable_content) unless file.respond_to?(:tempfile)

        data = file.tempfile.binmode.read
        type = Marcel::MimeType.for(StringIO.new(data))
        return render_error("invalid_photo", "Use a JPEG, PNG or WebP photo", status: :unprocessable_content) unless MealLog::PHOTO_TYPES.include?(type)
        return render_error("invalid_photo", "The photo is too large (max 5 MB)", status: :unprocessable_content) if data.bytesize > MealLog::MAX_PHOTO_BYTES

        # Whatever the client sent, store a downscaled JPEG so storage and downloads stay small.
        resized = downscale(data)
        return render_error("invalid_photo", "The photo could not be read", status: :unprocessable_content) unless resized

        @recipe.photo.attach(io: StringIO.new(resized), filename: "recipe.jpg", content_type: "image/jpeg", identify: false)
        @recipe.save!
        prepare_thumbnail
        render_resource RecipeResource, @recipe, status: :created
      rescue ActiveRecord::RecordInvalid
        @recipe.photo.detach if @recipe.photo.attached? && !@recipe.valid?
        render_error("invalid_photo", @recipe.errors.full_messages_for(:photo).first || "Invalid photo", status: :unprocessable_content)
      end

      def show
        return render_error("not_found", "Resource not found", status: :not_found) unless @recipe.photo.attached?

        thumb = params[:size] == "thumb"
        # `v` is the photo_version the app was given. Only a URL naming the current photo can be kept for long; without
        # it (older app versions) replacing the photo keeps the same URL.
        keep = params[:v] == @recipe.photo.blob.id ? UNCHANGING_PHOTO : CHANGEABLE_PHOTO
        send_private_photo(@recipe.photo, keep: keep, variant: ("thumb" if thumb)) { thumb ? thumbnail : @recipe.photo.download }
      end

      def destroy
        @recipe.photo.purge_later
        head :no_content
      end

      private

      MAX_SIDE = 1280

      def downscale(data)
        ImageProcessing::Vips.source(Vips::Image.new_from_buffer(data, "")).autorot.resize_to_limit(MAX_SIDE, MAX_SIDE).convert("jpeg").saver(quality: 80, strip: true).call.then { |f| f.binmode.read }
      rescue Vips::Error, StandardError => e
        Rails.logger.warn("Recipe photo resize failed: #{e.class}: #{e.message}")
        nil
      end

      # The stored thumbnail; made now for photos uploaded before thumbnails were kept. The full photo if that fails.
      def thumbnail
        @recipe.photo.variant(:thumb).processed.download
      rescue StandardError => e
        Rails.logger.warn("Recipe thumbnail failed: #{e.class}: #{e.message}")
        @recipe.photo.download
      end

      # Made at upload so the first list view doesn't wait. If it fails, the first request for it tries again.
      def prepare_thumbnail
        @recipe.photo.variant(:thumb).processed
      rescue StandardError => e
        Rails.logger.warn("Recipe thumbnail failed: #{e.class}: #{e.message}")
      end

      def set_recipe = @recipe = current_user.recipes.find(params[:recipe_id])
    end
  end
end
