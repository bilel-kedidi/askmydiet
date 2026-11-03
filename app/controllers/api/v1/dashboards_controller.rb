module Api
  module V1
    class DashboardsController < BaseController
      # `date` (YYYY-MM-DD) shows that day instead of today.
      def show
        date = params[:date].present? ? Date.iso8601(params[:date]) : current_user.today
        render json: DashboardSummary.new(current_user, date: date).today
      end
    end
  end
end
