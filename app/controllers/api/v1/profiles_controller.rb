module Api
  module V1
    class ProfilesController < BaseController
      def show
        render_resource ProfileResource, current_user.profile
      end

      def update
        current_user.profile.update!(profile_params)
        render_resource ProfileResource, current_user.profile
      end

      private

      def profile_params
        params.expect(profile: [ :goal_type, :birth_date, :sex, :height_cm, :activity_level, :start_weight_kg,
                                 :target_weight_kg, :target_date, :daily_calorie_target, :daily_water_target_ml ])
      end
    end
  end
end
