module Api
  module V1
    # POST multipart: `photo` (JPEG/PNG/WebP, max 5 MB), optional `taken_on` and `note`.
    class ProgressPhotosController < BaseController
      include PrivatePhotoStreaming

      def index
        render_collection ProgressPhotoResource, current_user.progress_photos.order(taken_on: :desc, created_at: :desc).limit(MAX_PAGE)
      end

      def create
        file = params[:photo]
        return render_error("invalid_photo", "Add a photo", status: :unprocessable_content) unless file.respond_to?(:tempfile)

        data = file.tempfile.binmode.read
        type = Marcel::MimeType.for(StringIO.new(data))
        record = current_user.progress_photos.new(taken_on: params[:taken_on].presence, note: params[:note].presence&.first(200))
        record.photo.attach(io: StringIO.new(data), filename: "progress.#{type.to_s.split('/').last}", content_type: type, identify: false)
        record.save!
        render_resource ProgressPhotoResource, record, status: :created
      end

      def photo
        record = current_user.progress_photos.find(params[:id])
        send_private_photo record.photo, keep: UNCHANGING_PHOTO
      end

      def destroy
        current_user.progress_photos.find(params[:id]).destroy!
        head :no_content
      end
    end
  end
end
