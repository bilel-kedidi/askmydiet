module Api
  module V1
    class WeeklySummariesController < BaseController
      def show
        week_of = params[:week_of] ? Date.iso8601(params[:week_of]) : current_user.today
        render json: WeeklySummary.new(current_user, week_of: week_of).call
      end
    end
  end
end
