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

  def logged_days
    @user.meal_logs.where(eaten_on: ..@date).distinct.order(:eaten_on).pluck(:eaten_on)
  end

  # Grams eaten today and each macro's share of the calories those grams account for. Meals logged without macros
  # (typed in by hand) are counted separately so the app can say the totals are partial.
  def macros
    meals = @user.meal_logs.where(eaten_on: @date)
    protein, carbs, fat = %i[protein_g carbs_g fat_g].map { |c| meals.sum(c).to_f.round(1) }
    kcal = { protein: protein * 4, carbs: carbs * 4, fat: fat * 9 }
    total = kcal.values.sum
    share = ->(v) { total.positive? ? (v * 100.0 / total).round : nil }
    { protein_g: protein, carbs_g: carbs, fat_g: fat, targets: macro_targets,
      share_pct: { protein: share.(kcal[:protein]), carbs: share.(kcal[:carbs]), fat: share.(kcal[:fat]) },
      meals_total: meals.count, meals_without_macros: meals.where(protein_g: nil, carbs_g: nil, fat_g: nil).count,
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
    weight = (@user.weigh_ins.order(measured_on: :desc).first&.weight_kg || profile&.start_weight_kg)&.to_f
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
