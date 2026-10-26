module Api
  module V1
    class AccountsController < BaseController
      def show
        render_resource UserResource, current_user
      end

      def update
        current_user.update!(params.expect(user: [ :name, :time_zone, :unit_system, :locale, :coach_checkins_enabled ]))
        render_resource UserResource, current_user
      end

      def destroy
        current_user.destroy!
        head :no_content
      end
    end
  end
end
