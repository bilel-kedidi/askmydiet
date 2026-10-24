module Api
  module V1
    class WorkoutLogsController < BaseController
      before_action :set_record, only: %i[show update destroy]

      def index
        scope = current_user.workout_logs.where(performed_on: date_range).order(performed_on: :desc, created_at: :desc).limit(MAX_PAGE)
        render_collection WorkoutLogResource, scope
      end

      def show = render_resource(WorkoutLogResource, @record)

      def create
        record = current_user.workout_logs.create!(record_params)
        render_resource WorkoutLogResource, record, status: :created
      end

      def update
        @record.update!(record_params)
        render_resource WorkoutLogResource, @record
      end

      def destroy
        @record.destroy!
        head :no_content
      end

      private

      def set_record = @record = current_user.workout_logs.find(params[:id])

      def record_params
        params.expect(workout_log: [ :plan_item_id, :performed_on, :workout_type, :duration_min, :status, :calories_burned ])
      end
    end
  end
end
