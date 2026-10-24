module Api
  module V1
    class CalorieSuggestionsController < BaseController
      def create
        profile = current_user.profile
        weight = current_user.weigh_ins.order(measured_on: :desc).first&.weight_kg || profile.start_weight_kg
        inputs = { weight_kg: weight, height_cm: profile.height_cm, age: profile.age, sex: profile.sex,
                   activity_level: profile.activity_level }
        missing = inputs.select { |_, v| v.blank? }.keys
        return render_error("incomplete_profile", "Profile is missing data", details: { missing: missing }) if missing.any?

        weekly = params[:weekly_loss_kg] || CalorieSuggestion::DEFAULT_WEEKLY_LOSS_KG
        result = CalorieSuggestion.new(**inputs, weekly_loss_kg: weekly).call
        render json: result.to_h.merge(calorie_floor: Profile::CALORIE_FLOOR)
      end
    end
  end
end
