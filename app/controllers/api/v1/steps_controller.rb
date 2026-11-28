module Api
  module V1
    class StepsController < BaseController
      def show
        render json: StepSummary.new(current_user).call
      end
    end
  end
end
