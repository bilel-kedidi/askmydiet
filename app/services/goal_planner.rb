# Stateless helper for the onboarding goal steps. For a goal type (lose / maintain / gain) it suggests a sensible
# target weight, and for each pace the daily calories and the date the target would be reached. Never saves anything.
#
# Safety limits (also enforced by Profile): losing at most 1 kg/week and never below BMI 18.5; gaining at most
# 0.5 kg/week and never above BMI 25; calories never below Profile::CALORIE_FLOOR.
class GoalPlanner
  LOSE_PACES = [ 0.25, 0.5, 0.75, 1.0 ].freeze
  GAIN_PACES = [ 0.1, 0.25, 0.5 ].freeze
  RECOMMENDED_PACE = { "lose" => 0.5, "gain" => 0.25, "maintain" => 0.0 }.freeze
  HEALTHY_BMI = 22.5
  HEALTHY_RANGE = (18.5..24.9)
  MAX_FIRST_GOAL_LOSS = 0.15 # first loss goal: at most 15% of current weight
  MAX_FIRST_GOAL_GAIN = 0.10 # first gain goal: at most 10%
  LARGE_DEFICIT_SHARE = 0.25

  def initialize(height_cm:, weight_kg:, goal_type: "lose", sex: nil, birth_date: nil, activity_level: nil, target_weight_kg: nil, today: Date.current)
    @height_cm = height_cm.to_f
    @weight_kg = weight_kg.to_f
    @goal_type = goal_type
    @sex = sex
    @birth_date = birth_date
    @activity_level = activity_level
    @target = target_weight_kg&.to_f
    @today = today
  end

  def call
    return maintain_plan if @goal_type == "maintain"

    suggested = suggested_target
    target = @target || suggested
    target_error = target_error_for(target)
    kg_to_change = (target - @weight_kg).abs.round(1)
    recommended = @goal_type == "gain" ? recommended_gain? : recommended_loss?(suggested)

    base.merge(
      goal_recommended: recommended,
      loss_recommended: @goal_type == "lose" && recommended,
      suggested_target_kg: suggested,
      target_options: target_options(suggested),
      target_weight_kg: target,
      target_error: target_error,
      kg_to_change: kg_to_change,
      recommended_pace_kg_per_week: RECOMMENDED_PACE.fetch(@goal_type),
      estimated_date_at_recommended_pace: kg_to_change.positive? && !target_error ? date_after(kg_to_change / RECOMMENDED_PACE.fetch(@goal_type)) : nil,
      paces: paces_for(kg_to_change, target_error),
      warnings: warnings
    )
  end

  private

  def base
    {
      goal_type: @goal_type,
      bmi: bmi.round(1),
      bmi_category: bmi_category,
      healthy_weight_range_kg: [ weight_for_bmi(HEALTHY_RANGE.min).ceil(1), weight_for_bmi(HEALTHY_RANGE.max).floor(1) ]
    }
  end

  def height_m = @height_cm / 100.0
  def bmi = @bmi ||= @weight_kg / (height_m**2)
  def weight_for_bmi(value) = value * (height_m**2)
  def half_kg(kg) = (kg * 2).round / 2.0
  def top_healthy_kg = weight_for_bmi(HEALTHY_RANGE.max).floor(1)
  def min_healthy_kg = weight_for_bmi(HEALTHY_RANGE.min).ceil(1)

  def bmi_category
    return "underweight" if bmi < 18.5
    return "healthy" if bmi < 25
    return "overweight" if bmi < 30

    "obese"
  end

  # --- maintain ---------------------------------------------------------------------------------------------------

  def maintain_plan
    base.merge(
      goal_recommended: true, loss_recommended: false, suggested_target_kg: @weight_kg, target_options: [],
      target_weight_kg: @weight_kg, target_error: nil, kg_to_change: 0.0, recommended_pace_kg_per_week: 0.0,
      estimated_date_at_recommended_pace: nil, paces: complete? ? [ pace_for(0.0) ] : [], warnings: []
    )
  end

  # --- lose / gain ------------------------------------------------------------------------------------------------

  def recommended_loss?(suggested)
    bmi > HEALTHY_RANGE.max || (bmi > 23 && suggested < @weight_kg)
  end

  def recommended_gain? = bmi < 25

  def warnings
    if @goal_type == "gain"
      return [ "Your BMI is above the healthy range, so gaining weight isn't recommended. If you want to build muscle, a trainer or doctor can help you plan it safely." ] if bmi >= 25
      return [ "Your BMI is below the healthy range. Gaining weight can help, and it's worth checking in with a doctor or dietitian too." ] if bmi < HEALTHY_RANGE.min
    elsif bmi < HEALTHY_RANGE.min
      return [ "Your BMI is below the healthy range, so losing weight isn't recommended. Please talk to a doctor or dietitian." ]
    end
    []
  end

  def suggested_target
    @goal_type == "gain" ? suggested_gain_target : suggested_loss_target
  end

  def suggested_loss_target
    return @weight_kg if bmi < HEALTHY_RANGE.min

    ideal = [ weight_for_bmi(HEALTHY_BMI), @weight_kg ].min
    capped = [ ideal, @weight_kg * (1 - MAX_FIRST_GOAL_LOSS) ].max
    rounded = half_kg([ capped, min_healthy_kg ].max)
    @weight_kg - rounded < 1 ? @weight_kg : rounded
  end

  def suggested_gain_target
    return @weight_kg if bmi >= 25

    goal = bmi < HEALTHY_RANGE.min ? weight_for_bmi(20.0) : @weight_kg * 1.05
    rounded = half_kg([ goal, @weight_kg * (1 + MAX_FIRST_GOAL_GAIN), top_healthy_kg ].min)
    rounded - @weight_kg < 1 ? @weight_kg : rounded
  end

  # Ready-made goals; the user can still type any target within the safe range. When two options coincide
  # the first label wins, so the more accurate one is listed first.
  def target_options(suggested)
    candidates = @goal_type == "gain" ? gain_candidates : loss_candidates(suggested)
    candidates.select { |_, kg| valid_option?(kg) }
              .uniq(&:last)
              .sort_by { |_, kg| @goal_type == "gain" ? kg : -kg }
              .map { |label, kg| { label: label, weight_kg: kg } }
  end

  def loss_candidates(suggested)
    return [] if bmi < HEALTHY_RANGE.min

    [ [ "Ideal weight", half_kg(weight_for_bmi(HEALTHY_BMI)) ], [ "Top of healthy range", top_healthy_kg ], [ "First milestone", suggested ] ]
  end

  def gain_candidates
    return [] if bmi >= 25

    healthy = bmi < HEALTHY_RANGE.min ? [ [ "Healthy weight", half_kg(weight_for_bmi(20.0)) ] ] : []
    healthy + [ [ "Small gain", half_kg(@weight_kg + 2) ], [ "Moderate gain", half_kg(@weight_kg * 1.05) ], [ "Larger gain", half_kg(@weight_kg * 1.10) ] ]
  end

  def valid_option?(kg)
    @goal_type == "gain" ? (kg >= @weight_kg + 1 && kg <= top_healthy_kg) : (kg <= @weight_kg - 1 && kg >= min_healthy_kg)
  end

  def target_error_for(target)
    if @goal_type == "gain"
      return "Your target must be above your current weight." unless target > @weight_kg
      return "That target is above a healthy BMI. Choose #{top_healthy_kg} kg or less." if target / (height_m**2) > Profile::MAX_TARGET_BMI

      nil
    else
      return "Your target must be below your current weight." unless target < @weight_kg
      return "That target is below a healthy BMI. Choose #{min_healthy_kg} kg or more." if target / (height_m**2) < HEALTHY_RANGE.min

      nil
    end
  end

  # --- paces ------------------------------------------------------------------------------------------------------

  def complete? = @sex && @birth_date && @activity_level

  def paces_for(kg_to_change, target_error)
    return [] unless complete? && kg_to_change.positive? && !target_error

    (@goal_type == "gain" ? GAIN_PACES : LOSE_PACES).map { |pace| pace_for(pace, kg_to_change) }
  end

  def pace_for(pace, kg_to_change = nil)
    signed = @goal_type == "gain" ? -pace : pace # CalorieSuggestion treats negative as a surplus
    r = CalorieSuggestion.new(weight_kg: @weight_kg, height_cm: @height_cm, age: age_on(@today), sex: @sex,
                              activity_level: @activity_level, weekly_loss_kg: signed).call
    effective = (r.daily_deficit.abs * 7.0 / CalorieSuggestion::KCAL_PER_KG).round(2)
    effective = 0.0 if @goal_type == "maintain"
    {
      weekly_kg: pace,
      daily_calories: r.suggested,
      floor_applied: r.floor_applied,
      effective_weekly_kg: effective,
      weeks: kg_to_change && effective.positive? ? (kg_to_change / effective).ceil : nil,
      target_date: kg_to_change && effective.positive? ? date_after(kg_to_change / effective) : nil,
      recommended: pace == RECOMMENDED_PACE.fetch(@goal_type),
      caution: caution_for(pace, r)
    }
  end

  def caution_for(pace, result)
    case @goal_type
    when "gain"
      "Fast for healthy gain. Without strength training much of it may be fat." if pace >= 0.5
    when "lose"
      if result.floor_applied then "Limited by the minimum safe calories, so you'd lose more slowly than this."
      elsif pace >= 1.0 then "Fast. Harder to stick to; best kept for a short time."
      elsif result.daily_deficit > result.tdee * LARGE_DEFICIT_SHARE then "Large daily deficit. You may feel hungry and tired."
      end
    end
  end

  def date_after(weeks) = @today + (weeks * 7).ceil

  def age_on(date)
    birth = @birth_date.is_a?(String) ? Date.iso8601(@birth_date) : @birth_date
    years = date.year - birth.year
    years -= 1 if date < birth + years.years
    years
  end
end
