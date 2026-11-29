class DashboardSummary
  def initialize(user, date: user.today)
    @user = user
    @date = date
  end

  def today
    profile = @user.profile
    consumed = day_meals[:calories]
    target = profile&.daily_calorie_target
    latest = latest_weigh_in

    {
      date: @date,
      calories: { consumed: consumed, target: target, remaining: target && (target - consumed), burned: burned },
      macros: macros,
      water: { consumed_ml: @user.water_logs.where(logged_on: @date).sum(:amount_ml), target_ml: profile&.water_target_ml },
      activity: activity,
      workouts_done: @user.workout_logs.done.where(performed_on: @date).count,
      workouts_planned: @user.plan_items.active.on_weekday(@date.wday).where(kind: "workout").count,
      streak_days: streak,
      best_streak_days: best_streak,
      streak_milestone: streak_milestone,
      weekly_budget: @date == @user.today ? WeeklyBudget.new(@user, date: @date).call : nil,
      wellbeing_mode: @user.coach_safety_mode?,
      low_intake_yesterday: low_intake.present?,
      low_intake_one_meal: low_intake&.one_meal || false,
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
    @streak ||= count_streak(logged_days.last(STREAK_LOOKBACK).reverse)
  end

  STREAK_LOOKBACK = 400

  def count_streak(days)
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

  STREAK_MILESTONES = [ 7, 14, 30, 60, 100, 200, 365 ].freeze

  # Longest run of consecutive logged days up to the shown date (never lower than the current streak).
  def best_streak
    days = logged_days
    best = run = 0
    previous = nil
    days.each do |d|
      run = previous && d == previous + 1 ? run + 1 : 1
      best = [ best, run ].max
      previous = d
    end
    [ best, streak ].max
  end

  # The badge the current streak has reached: the highest milestone at or below it, or nil before the first.
  def streak_milestone
    STREAK_MILESTONES.reverse.find { |m| streak >= m }
  end

  # Estimated energy burned that day (resting + exercise); nil without the profile details it needs.
  def burned = EnergyBalance.new(@user, @date..@date).days.first&.dig(:burned)

  # Yesterday's log had food but very little; only shown on today's dashboard.
  def low_intake
    return @low_intake if defined?(@low_intake)

    @low_intake = @date == @user.today ? LowIntake.on(@user, @date - 1) : nil
  end

  private

  # Every date with a meal up to the shown one, oldest first. Both streaks come from this one query.
  def logged_days
    @logged_days ||= @user.meal_logs.where(eaten_on: ..@date).distinct.order(:eaten_on).pluck(:eaten_on)
  end

  def latest_weigh_in
    return @latest_weigh_in if defined?(@latest_weigh_in)

    @latest_weigh_in = @user.weigh_ins.order(measured_on: :desc).first
  end

  DAY_TOTALS = [
    "COALESCE(SUM(calories), 0)", "COALESCE(SUM(protein_g), 0)", "COALESCE(SUM(carbs_g), 0)", "COALESCE(SUM(fat_g), 0)",
    "COUNT(*)", "COUNT(*) FILTER (WHERE protein_g IS NULL AND carbs_g IS NULL AND fat_g IS NULL)"
  ].map { |sql| Arel.sql(sql) }.freeze

  # The shown day's meal totals, read once.
  def day_meals
    @day_meals ||= %i[calories protein_g carbs_g fat_g total without_macros].zip(@user.meal_logs.where(eaten_on: @date).pick(*DAY_TOTALS)).to_h
  end

  # Grams eaten today and each macro's share of the calories those grams account for. Meals logged without macros
  # (typed in by hand) are counted separately so the app can say the totals are partial.
  def macros
    protein, carbs, fat = day_meals.values_at(:protein_g, :carbs_g, :fat_g).map { |grams| grams.to_f.round(1) }
    kcal = { protein: protein * 4, carbs: carbs * 4, fat: fat * 9 }
    total = kcal.values.sum
    share = ->(v) { total.positive? ? (v * 100.0 / total).round : nil }
    { protein_g: protein, carbs_g: carbs, fat_g: fat, targets: macro_targets,
      share_pct: { protein: share.(kcal[:protein]), carbs: share.(kcal[:carbs]), fat: share.(kcal[:fat]) },
      meals_total: day_meals[:total], meals_without_macros: day_meals[:without_macros],
      protein_tip: protein_tip }
  end

  # nil unless the last week shows protein clearly below a rough guide.
  def protein_tip
    i = NutritionInsights.new(@user, date: @date).call
    return unless i[:enough] && i[:protein_low]

    { avg_g: i[:avg][:protein_g], target_g: i[:protein_target_g], days: i[:days] }
  end

  PROTEIN_G_PER_KG = { "lose" => 1.8, "maintain" => 1.4, "gain" => 1.8 }.freeze
  MAX_PROTEIN_SHARE = 0.35
  FAT_SHARE = 0.27

  # A guide, not a prescription: protein from body weight and goal (capped at 35% of calories so a heavy user is not
  # sent to 250 g), fat at 27% of calories, carbohydrates fill the rest. Nil without a calorie target and a weight.
  def macro_targets
    profile = @user.profile
    kcal = profile&.daily_calorie_target
    weight = (latest_weigh_in&.weight_kg || profile&.start_weight_kg)&.to_f
    return unless kcal&.positive? && weight&.positive?

    protein = [ weight * PROTEIN_G_PER_KG.fetch(profile.goal_type.to_s, 1.4), kcal * MAX_PROTEIN_SHARE / 4 ].min.round
    fat = (kcal * FAT_SHARE / 9).round
    carbs = [ ((kcal - protein * 4 - fat * 9) / 4.0).round, 0 ].max
    { protein_g: protein, carbs_g: carbs, fat_g: fat }
  end

  def activity
    return unless @user.health_connected?

    a = @user.daily_activities.find_by(date: @date)
    { steps: a&.steps || 0, active_kcal: a&.active_kcal, step_target: @user.profile&.step_target }
  end

  def progress_pct(profile, latest)
    return unless profile&.start_weight_kg && profile.target_weight_kg && latest
    return if profile.goal_type == "maintain"

    total = profile.start_weight_kg - profile.target_weight_kg
    return if total.zero?

    (((profile.start_weight_kg - latest.weight_kg) / total) * 100).round(1).to_f.clamp(0, 100)
  end
end
