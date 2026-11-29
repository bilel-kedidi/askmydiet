module Api
  module V1
    class MealLogsController < BaseController
      before_action :set_record, only: %i[show update destroy]

      def index
        scope = current_user.meal_logs.with_attached_photo.where(eaten_on: date_range).order(eaten_on: :desc, created_at: :desc).limit(MAX_PAGE)
        render_collection MealLogResource, scope
      end

      def show = render_resource(MealLogResource, @record)

      def create
        record = current_user.meal_logs.new(record_params)
        attach_photo(record)
        record.save!
        render_resource MealLogResource, record, status: :created
      end

      # Streams the photo to its owner only (no public or signed URLs).
      def photo
        record = current_user.meal_logs.find(params[:id])
        return head :not_found unless record.photo.attached?

        response.headers["Cache-Control"] = "private, max-age=3600"
        send_data record.photo.download, type: record.photo.content_type, disposition: "inline"
      end

      def update
        @record.update!(record_params)
        render_resource MealLogResource, @record
      end

      def destroy
        @record.destroy!
        head :no_content
      end

      private

      def set_record = @record = current_user.meal_logs.find(params[:id])

      def record_params
        params.expect(meal_log: [ :plan_item_id, :saved_food_id, :portions, :eaten_on, :meal_type, :name, :calories, :protein_g, :carbs_g, :fat_g, :calorie_source,
                                  { estimate_details: {} } ])
      end

      def attach_photo(record)
        signed_id = params.dig(:meal_log, :photo_signed_id)
        return if signed_id.blank?

        blob = ActiveStorage::Blob.find_signed(signed_id, purpose: :meal_photo)
        if blob.nil? || blob.metadata["user_id"] != current_user.id || blob.attachments.exists?
          record.errors.add(:photo, "is invalid or expired")
          raise ActiveRecord::RecordInvalid, record
        end
        record.photo.attach(blob)
      end
    end
  end
end
