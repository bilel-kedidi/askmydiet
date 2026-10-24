module Api
  module V1
    class WaterLogsController < BaseController
      def index
        scope = current_user.water_logs.where(logged_on: date_range).order(logged_at: :desc).limit(MAX_PAGE)
        render_collection WaterLogResource, scope
      end

      def create
        log = current_user.water_logs.create!(params.expect(water_log: %i[amount_ml logged_on]))
        render_resource WaterLogResource, log, status: :created
      end

      def destroy
        current_user.water_logs.find(params[:id]).destroy!
        head :no_content
      end
    end
  end
end
