# Suggests (never applies) a different activity level when a month of measured steps disagrees with the one the user
# chose. The calorie target moves with it so the user's deficit or surplus stays the same. Safety rules:
# one level at a time, needs 14+ days of data, never in wellbeing mode, at most once a month, and the calorie
# floor is kept. The user always confirms (the app then saves it through PATCH /profile).
class ActivityRecalibration
  WINDOW_DAYS = 28
  MIN_DAYS = 14
  COOLDOWN = 30.days
  LEVELS = Profile::ACTIVITY_LEVELS
  # Typical daily-step bands: under 5k sedentary, 5-7.5k light, 7.5-10k moderate, 10-12.5k active, 12.5k+ very active.
  BANDS = [ [ 5_000, "sedentary" ], [ 7_500, "light" ], [ 10_000, "moderate" ], [ 12_500, "active" ] ].freeze

  Suggestion = Struct.new(:current_level, :suggested_level, :avg_steps, :days_with_data, :current_calorie_target, :suggested_calorie_target, keyword_init: true)

  def initialize(user, now: Time.current)
    @user = user
    @now = now
  end

  def call
    return unless eligible?

    days = @user.daily_activities.between(@now.to_date - WINDOW_DAYS, @now.to_date).where("steps > 0")
    count = days.count
    return if count < MIN_DAYS

    avg = days.average(:steps).to_f
    current = @user.profile.activity_level
    suggested = step_toward(current, level_for(avg))
    return if suggested == current
    return if @user.coach_safety_mode? && new_target(current, suggested) <= @user.profile.daily_calorie_target # never a lower target in wellbeing mode

    Suggestion.new(current_level: current, suggested_level: suggested, avg_steps: avg.round, days_with_data: count,
                   current_calorie_target: @user.profile.daily_calorie_target, suggested_calorie_target: new_target(current, suggested))
  end

  private

  def eligible?
    p = @user.profile
    @user.health_connected? && p.activity_level && p.sex && p.birth_date && p.height_cm && p.daily_calorie_target &&
      (@user.health_nudge_dismissed_at.nil? || @user.health_nudge_dismissed_at < @now - COOLDOWN)
  end

  def level_for(avg_steps) = BANDS.find { |limit, _| avg_steps < limit }&.last || "very_active"

  # Move one level at a time towards the measured one.
  def step_toward(current, measured)
    from = LEVELS.index(current)
    to = LEVELS.index(measured)
    LEVELS[from + (to <=> from)]
  end

  def maintenance(level)
    p = @user.profile
    weight = @user.weigh_ins.order(measured_on: :desc).first&.weight_kg || p.start_weight_kg
    CalorieSuggestion.new(weight_kg: weight, height_cm: p.height_cm, age: p.age, sex: p.sex, activity_level: level, weekly_loss_kg: 0).call.tdee
  end

  def new_target(current, suggested)
    target = @user.profile.daily_calorie_target + (maintenance(suggested) - maintenance(current))
    target.clamp(Profile::CALORIE_FLOOR, 6000)
  end
end
