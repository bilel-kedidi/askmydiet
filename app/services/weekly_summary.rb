class WeeklySummary
  def initialize(user, week_of: user.today)
    @user = user
    @from = week_of.beginning_of_week(:monday)
    @to = @from + 6
  end

  def call
    by_day = @user.meal_logs.between(@from, @to).group(:eaten_on).sum(:calories)
    water = @user.water_logs.between(@from, @to).group(:logged_on).sum(:amount_ml)
    days = (@from..@to).map { |d| { date: d, calories: by_day.fetch(d, 0), water_ml: water.fetch(d, 0) } }
    logged = days.select { |d| d[:calories].positive? }
    weigh_ins = @user.weigh_ins.between(@from, @to).order(:measured_on)

    {
      from: @from, to: @to,
      target: @user.profile&.daily_calorie_target,
      days: days,
      avg_calories: logged.empty? ? nil : (logged.sum { |d| d[:calories] } / logged.size.to_f).round,
      days_logged: logged.size,
      workouts_done: @user.workout_logs.done.between(@from, @to).count,
      workouts_skipped: @user.workout_logs.between(@from, @to).where(status: "skipped").count,
      weight_change_kg: weigh_ins.size >= 2 ? (weigh_ins.last.weight_kg - weigh_ins.first.weight_kg).to_f.round(1) : nil
    }
  end
end
