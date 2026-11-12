module Api
  module V1
    # The user's own photo of a recipe. POST multipart `photo` (JPEG/PNG/WebP, max 5 MB) replaces any earlier one.
    # Behind the :recipe_catalog flag (404 when it is off). Photos are private and only streamed back to their owner.
    class RecipePhotosController < BaseController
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
        render_resource RecipeResource, @recipe, status: :created
      rescue ActiveRecord::RecordInvalid
        @recipe.photo.detach if @recipe.photo.attached? && !@recipe.valid?
        render_error("invalid_photo", @recipe.errors.full_messages_for(:photo).first || "Invalid photo", status: :unprocessable_content)
      end

      def show
        return render_error("not_found", "Resource not found", status: :not_found) unless @recipe.photo.attached?

        response.headers["Cache-Control"] = "private, max-age=3600"
        bytes = params[:size] == "thumb" ? thumbnail : @recipe.photo.download
        send_data bytes, type: @recipe.photo.content_type, disposition: "inline"
      end

      def destroy
        @recipe.photo.purge_later
        head :no_content
      end

      private

      MAX_SIDE = 1280
      THUMB_SIDE = 240

      def downscale(data)
        ImageProcessing::Vips.source(Vips::Image.new_from_buffer(data, "")).autorot.resize_to_limit(MAX_SIDE, MAX_SIDE).convert("jpeg").saver(quality: 80, strip: true).call.then { |f| f.binmode.read }
      rescue Vips::Error, StandardError => e
        Rails.logger.warn("Recipe photo resize failed: #{e.class}: #{e.message}")
        nil
      end

      def thumbnail
        ImageProcessing::Vips.source(Vips::Image.new_from_buffer(@recipe.photo.download, "")).resize_to_fill(THUMB_SIDE, THUMB_SIDE).convert("jpeg").saver(quality: 75, strip: true).call.binmode.read
      rescue StandardError
        @recipe.photo.download
      end

      def set_recipe = @recipe = current_user.recipes.find(params[:recipe_id])
    end
  end
end
