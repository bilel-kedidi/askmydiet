# Stateless helper for the onboarding goal steps: a sensible target weight, and for each pace
# the daily calories and the date the target would be reached. Never saves anything.
class GoalPlanner
  PACES = [ 0.25, 0.5, 0.75, 1.0 ].freeze
  RECOMMENDED_PACE = 0.5
  HEALTHY_BMI = 22.5
  HEALTHY_RANGE = (18.5..24.9)
  MAX_FIRST_GOAL_LOSS = 0.15 # first goal: at most 15% of current weight
  LARGE_DEFICIT_SHARE = 0.25

  def initialize(height_cm:, weight_kg:, sex: nil, birth_date: nil, activity_level: nil, target_weight_kg: nil, today: Date.current)
    @height_cm = height_cm.to_f
    @weight_kg = weight_kg.to_f
    @sex = sex
    @birth_date = birth_date
    @activity_level = activity_level
    @target = target_weight_kg&.to_f
    @today = today
  end

  def call
    warnings = []
    loss_recommended = bmi > HEALTHY_RANGE.max
    warnings << "Your BMI is below the healthy range, so losing weight isn't recommended. Please talk to a doctor or dietitian." if bmi < HEALTHY_RANGE.min
    suggested = suggested_target
    loss_recommended ||= bmi > 23 && suggested < @weight_kg # allow a small goal at the top of the healthy range

    target = @target || suggested
    target_error = target_error_for(target)
    kg_to_lose = (@weight_kg - target).round(1)

    {
      bmi: bmi.round(1),
      bmi_category: bmi_category,
      healthy_weight_range_kg: [ weight_for_bmi(HEALTHY_RANGE.min).ceil(1), weight_for_bmi(HEALTHY_RANGE.max).floor(1) ],
      loss_recommended: loss_recommended,
      suggested_target_kg: suggested,
      target_options: target_options(suggested),
      target_weight_kg: target,
      target_error: target_error,
      kg_to_lose: kg_to_lose,
      recommended_pace_kg_per_week: RECOMMENDED_PACE,
      estimated_date_at_recommended_pace: kg_to_lose.positive? && !target_error ? date_after(kg_to_lose / RECOMMENDED_PACE) : nil,
      paces: paces_for(kg_to_lose, target_error),
      warnings: warnings
    }
  end

  private

  def height_m = @height_cm / 100.0
  def bmi = @bmi ||= @weight_kg / (height_m**2)
  def weight_for_bmi(value) = value * (height_m**2)

  def bmi_category
    return "underweight" if bmi < 18.5
    return "healthy" if bmi < 25
    return "overweight" if bmi < 30

    "obese"
  end

  def suggested_target
    return @weight_kg if bmi < HEALTHY_RANGE.min

    ideal = [ weight_for_bmi(HEALTHY_BMI), @weight_kg ].min
    capped = [ ideal, @weight_kg * (1 - MAX_FIRST_GOAL_LOSS) ].max
    floor = weight_for_bmi(HEALTHY_RANGE.min).ceil(1)
    rounded = ([ capped, floor ].max * 2).round / 2.0 # nearest 0.5 kg
    @weight_kg - rounded < 1 ? @weight_kg : rounded
  end

  # Ready-made goals to pick from; the user can still type any target above a healthy BMI.
  # Ideal comes first so that when two options coincide, the more accurate label wins.
  def target_options(suggested)
    return [] if bmi < HEALTHY_RANGE.min

    floor = weight_for_bmi(HEALTHY_RANGE.min).ceil(1)
    candidates = [
      [ "Ideal weight", (weight_for_bmi(HEALTHY_BMI) * 2).round / 2.0 ],
      [ "Top of healthy range", weight_for_bmi(HEALTHY_RANGE.max).floor(1) ],
      [ "First milestone", suggested ]
    ]
    candidates.select { |_, kg| kg <= @weight_kg - 1 && kg >= floor }
              .uniq(&:last)
              .sort_by { |_, kg| -kg }
              .map { |label, kg| { label: label, weight_kg: kg } }
  end

  def target_error_for(target)
    return "Your target must be below your current weight." unless target < @weight_kg
    return "That target is below a healthy BMI. Choose #{weight_for_bmi(HEALTHY_RANGE.min).ceil(1)} kg or more." if target / (height_m**2) < HEALTHY_RANGE.min

    nil
  end

  def paces_for(kg_to_lose, target_error)
    return [] unless @sex && @birth_date && @activity_level && kg_to_lose.positive? && !target_error

    age = age_on(@today)
    PACES.map do |pace|
      r = CalorieSuggestion.new(weight_kg: @weight_kg, height_cm: @height_cm, age: age, sex: @sex,
                                activity_level: @activity_level, weekly_loss_kg: pace).call
      effective = (r.daily_deficit * 7.0 / CalorieSuggestion::KCAL_PER_KG).round(2)
      {
        weekly_loss_kg: pace,
        daily_calories: r.suggested,
        floor_applied: r.floor_applied,
        effective_weekly_loss_kg: effective,
        weeks: effective.positive? ? (kg_to_lose / effective).ceil : nil,
        target_date: effective.positive? ? date_after(kg_to_lose / effective) : nil,
        recommended: pace == RECOMMENDED_PACE,
        caution: caution_for(pace, r)
      }
    end
  end

  def caution_for(pace, result)
    return "Limited by the minimum safe calories, so you'd lose more slowly than this." if result.floor_applied
    return "Fast. Harder to stick to; best kept for a short time." if pace >= 1.0
    return "Large daily deficit. You may feel hungry and tired." if result.daily_deficit > result.tdee * LARGE_DEFICIT_SHARE

    nil
  end

  def date_after(weeks) = @today + (weeks * 7).ceil

  def age_on(date)
    birth = @birth_date.is_a?(String) ? Date.iso8601(@birth_date) : @birth_date
    years = date.year - birth.year
    years -= 1 if date < birth + years.years
    years
  end
end
