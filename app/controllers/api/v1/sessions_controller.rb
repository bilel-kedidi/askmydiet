module Api
  module V1
    class SessionsController < BaseController
      def destroy
        Current.session.destroy!
        head :no_content
      end
    end
  end
end
