class DashboardSummary
  def initialize(user, date: user.today)
    @user = user
    @date = date
  end

  def today
    profile = @user.profile
    consumed = @user.meal_logs.where(eaten_on: @date).sum(:calories)
    target = profile&.daily_calorie_target
    latest = @user.weigh_ins.order(measured_on: :desc).first

    {
      date: @date,
      calories: { consumed: consumed, target: target, remaining: target && (target - consumed) },
      water: { consumed_ml: @user.water_logs.where(logged_on: @date).sum(:amount_ml), target_ml: profile&.water_target_ml },
      activity: activity,
      workouts_done: @user.workout_logs.done.where(performed_on: @date).count,
      streak_days: streak,
      weight: {
        latest_kg: latest&.weight_kg&.to_f,
        start_kg: profile&.start_weight_kg&.to_f,
        target_kg: profile&.target_weight_kg&.to_f,
        goal_type: profile&.goal_type,
        progress_pct: progress_pct(profile, latest)
      }
    }
  end

  # Consecutive days with at least one meal logged. A missing log for today
  # does not break the streak until the day is over.
  def streak
    days = @user.meal_logs.where(eaten_on: ..@date).distinct.order(eaten_on: :desc).limit(400).pluck(:eaten_on)
    cursor = days.first == @date ? @date : @date - 1
    count = 0
    days.each do |d|
      next if d > cursor
      break unless d == cursor

      count += 1
      cursor -= 1
    end
    count
  end

  private

  def activity
    return unless @user.health_connected?

    a = @user.daily_activities.find_by(date: @date)
    { steps: a&.steps || 0, active_kcal: a&.active_kcal }
  end

  def progress_pct(profile, latest)
    return unless profile&.start_weight_kg && profile.target_weight_kg && latest
    return if profile.goal_type == "maintain"

    total = profile.start_weight_kg - profile.target_weight_kg
    return if total.zero?

    (((profile.start_weight_kg - latest.weight_kg) / total) * 100).round(1).to_f.clamp(0, 100)
  end
end
