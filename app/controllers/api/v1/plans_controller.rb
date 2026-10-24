module Api
  module V1
    class PlansController < BaseController
      # The plan for one day: active items scheduled that weekday, with their log status.
      def show
        date = params[:date] ? Date.iso8601(params[:date]) : current_user.today
        items = current_user.plan_items.active.on_weekday(date.wday).order(:time_of_day, :created_at)
        meals = current_user.meal_logs.where(eaten_on: date, plan_item_id: items.map(&:id)).group_by(&:plan_item_id)
        workouts = current_user.workout_logs.where(performed_on: date, plan_item_id: items.map(&:id)).group_by(&:plan_item_id)

        data = items.map do |item|
          logs = item.kind == "meal" ? meals[item.id] : workouts[item.id]
          status = if logs.blank? then "pending"
          elsif item.kind == "workout" && logs.all? { |l| l.status == "skipped" } then "skipped"
          else "done"
          end
          PlanItemResource.new(item).to_h.merge(status: status)
        end
        render json: { date: date, data: data }
      end
    end
  end
end
