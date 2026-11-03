module Api
  module V1
    # Public: the app shows a plan before the user creates an account. It reads nothing and saves nothing.
    class GoalPreviewsController < BaseController
      skip_before_action :authenticate!
      # A token, when sent, only picks the user's language; there is no sign-in requirement.
      prepend_before_action :identify_if_signed_in

      def create
        p = params.permit(:height_cm, :weight_kg, :sex, :birth_date, :activity_level, :target_weight_kg, :goal_type)
        height = Float(p[:height_cm], exception: false)
        weight = Float(p[:weight_kg], exception: false)
        problems = {}
        problems[:height_cm] = [ "must be between 100 and 250" ] unless height&.between?(100, 250)
        problems[:weight_kg] = [ "must be between 30 and 400" ] unless weight&.between?(30, 400)
        goal_type = p[:goal_type].presence || "lose"
        problems[:goal_type] = [ "is not valid" ] unless Profile::GOAL_TYPES.include?(goal_type)
        problems[:sex] = [ "is not valid" ] if p[:sex].present? && !Profile::SEXES.include?(p[:sex])
        problems[:activity_level] = [ "is not valid" ] if p[:activity_level].present? && !Profile::ACTIVITY_LEVELS.include?(p[:activity_level])
        birth = p[:birth_date].present? ? (Date.iso8601(p[:birth_date]) rescue nil) : nil
        problems[:birth_date] = [ "is not a valid date" ] if p[:birth_date].present? && birth.nil?
        return render_error("validation_failed", "Validation failed", details: problems, status: :unprocessable_content) if problems.any?

        plan = GoalPlanner.new(height_cm: height, weight_kg: weight, goal_type: goal_type, sex: p[:sex].presence, birth_date: birth,
                               activity_level: p[:activity_level].presence, target_weight_kg: p[:target_weight_kg].presence,
                               today: Date.current).call
        render json: plan
      end

      private

      def identify_if_signed_in
        authenticate_with_http_token { |token, _| Current.session = Session.authenticate(token) }
      end
    end
  end
end
