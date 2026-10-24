module Api
  module V1
    class MealLogsController < BaseController
      before_action :set_record, only: %i[show update destroy]

      def index
        scope = current_user.meal_logs.where(eaten_on: date_range).order(eaten_on: :desc, created_at: :desc).limit(MAX_PAGE)
        render_collection MealLogResource, scope
      end

      def show = render_resource(MealLogResource, @record)

      def create
        record = current_user.meal_logs.create!(record_params)
        render_resource MealLogResource, record, status: :created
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
        params.expect(meal_log: [ :plan_item_id, :eaten_on, :meal_type, :name, :calories, :protein_g, :carbs_g, :fat_g ])
      end
    end
  end
end
