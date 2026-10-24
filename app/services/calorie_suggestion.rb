# Mifflin-St Jeor BMR x activity factor, minus a deficit derived from the
# desired weekly loss (7700 kcal ~ 1 kg), clamped to Profile::CALORIE_FLOOR.
class CalorieSuggestion
  ACTIVITY_FACTORS = {
    "sedentary" => 1.2, "light" => 1.375, "moderate" => 1.55, "active" => 1.725, "very_active" => 1.9
  }.freeze
  KCAL_PER_KG = 7700
  DEFAULT_WEEKLY_LOSS_KG = 0.5

  Result = Struct.new(:bmr, :tdee, :daily_deficit, :suggested, :floor_applied, keyword_init: true)

  def initialize(weight_kg:, height_cm:, age:, sex:, activity_level:, weekly_loss_kg: DEFAULT_WEEKLY_LOSS_KG)
    @weight_kg = weight_kg.to_f
    @height_cm = height_cm.to_f
    @age = age
    @sex = sex
    @activity_level = activity_level
    # Negative values mean gaining weight (a calorie surplus); both directions are capped at the safe maximum.
    @weekly_loss_kg = weekly_loss_kg.to_f.clamp(-Profile::MAX_WEEKLY_GAIN_KG, Profile::MAX_WEEKLY_LOSS_KG)
  end

  def call
    bmr = (10 * @weight_kg) + (6.25 * @height_cm) - (5 * @age) + (@sex == "male" ? 5 : -161)
    tdee = bmr * ACTIVITY_FACTORS.fetch(@activity_level)
    deficit = (@weekly_loss_kg * KCAL_PER_KG / 7).round
    raw = (tdee - deficit).round
    suggested = [ raw, Profile::CALORIE_FLOOR ].max

    Result.new(bmr: bmr.round, tdee: tdee.round, daily_deficit: tdee.round - suggested,
               suggested: suggested, floor_applied: raw < Profile::CALORIE_FLOOR)
  end
end
