module Api
  module V1
    class ProfilesController < BaseController
      def show
        render_resource ProfileResource, current_user.profile
      end

      def update
        profile = current_user.profile
        profile.assign_attributes(profile_params)
        if current_user.coach_safety_mode? && profile.tightens_diet?
          return render_error("wellbeing_paused", I18n.t("server.wellbeing.goal_paused"), status: :forbidden)
        end

        profile.save!
        render_resource ProfileResource, current_user.profile
      end

      private

      def profile_params
        params.expect(profile: [ :goal_type, :birth_date, :sex, :height_cm, :activity_level, :start_weight_kg,
                                 :target_weight_kg, :target_date, :daily_calorie_target, :daily_water_target_ml,
                                 :daily_step_target ])
      end
    end
  end
end
