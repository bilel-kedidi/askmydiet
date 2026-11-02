module Api
  module V1
    class EnergyBalancesController < BaseController
      def show
        render json: { data: EnergyBalance.new(current_user, date_range).days }
      end
    end
  end
end
