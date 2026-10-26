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
      macros: macros,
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

  # Grams eaten today and each macro's share of the calories those grams account for. Meals logged without macros
  # (typed in by hand) are counted separately so the app can say the totals are partial.
  def macros
    meals = @user.meal_logs.where(eaten_on: @date)
    protein, carbs, fat = %i[protein_g carbs_g fat_g].map { |c| meals.sum(c).to_f.round(1) }
    kcal = { protein: protein * 4, carbs: carbs * 4, fat: fat * 9 }
    total = kcal.values.sum
    share = ->(v) { total.positive? ? (v * 100.0 / total).round : nil }
    { protein_g: protein, carbs_g: carbs, fat_g: fat,
      share_pct: { protein: share.(kcal[:protein]), carbs: share.(kcal[:carbs]), fat: share.(kcal[:fat]) },
      meals_total: meals.count, meals_without_macros: meals.where(protein_g: nil, carbs_g: nil, fat_g: nil).count }
  end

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
