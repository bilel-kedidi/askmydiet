module Api
  module V1
    # Calories eaten per day for a date range (a week strip or a month calendar), with what the app needs to colour each
    # day: the daily target, the goal type and whether wellbeing mode is on.
    class DaySummariesController < BaseController
      MAX_DAYS = 62

      def show
        to = params[:to].present? ? Date.iso8601(params[:to]) : current_user.today
        from = params[:from].present? ? Date.iso8601(params[:from]) : to - 6
        return render_error("validation_failed", "from must be before to and at most #{MAX_DAYS} days apart", status: :unprocessable_content) if from > to || (to - from) >= MAX_DAYS

        eaten = current_user.meal_logs.between(from, to).group(:eaten_on).sum(:calories)
        profile = current_user.profile
        render json: {
          target: profile&.daily_calorie_target, goal_type: profile&.goal_type, wellbeing_mode: current_user.coach_safety_mode?,
          low_intake_kcal: Profile::LOW_INTAKE_KCAL,
          days: (from..to).map { |d| { date: d, calories: eaten.fetch(d, 0) } }
        }
      end
    end
  end
end
