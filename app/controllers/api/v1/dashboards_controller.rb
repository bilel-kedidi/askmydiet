module Api
  module V1
    class DashboardsController < BaseController
      def show
        render json: DashboardSummary.new(current_user).today
      end
    end
  end
end
