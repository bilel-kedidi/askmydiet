# What the last week of eating says about protein and the macro balance. Feeds the coach's context and the app's
# protein tip. A rough guide only: it never changes a calorie target and is switched off in wellbeing mode.
class NutritionInsights
  WINDOW_DAYS = 7
  MIN_DAYS = 3 # days with macros logged before saying anything
  PROTEIN_G_PER_KG = { "lose" => 1.4, "maintain" => 1.2, "gain" => 1.6 }.freeze
  LOW_FRACTION = 0.85
  HIGH_FAT_SHARE = 45

  DAILY_MACROS = %w[protein_g carbs_g fat_g].map { |column| Arel.sql("COALESCE(SUM(#{column}), 0)") }.freeze

  def initialize(user, date: user.today)
    @user = user
    @date = date
  end

  def call
    meals = @user.meal_logs.where(eaten_on: (@date - WINDOW_DAYS + 1)..@date).where.not(protein_g: nil)
    per_day = meals.group(:eaten_on).pluck(*DAILY_MACROS)
    days = per_day.size
    return { days: days, enough: false } if days < MIN_DAYS

    protein, carbs, fat = per_day.transpose.map { |grams| grams.sum.to_f / days }
    kcal = protein * 4 + carbs * 4 + fat * 9
    target = protein_target
    {
      days: days, enough: true,
      avg: { protein_g: protein.round, carbs_g: carbs.round, fat_g: fat.round },
      fat_share_pct: kcal.positive? ? (fat * 9 * 100 / kcal).round : nil,
      protein_target_g: target,
      protein_low: target.present? && protein < target * LOW_FRACTION,
      frequent_meals: frequent_meals
    }
  end

  private

  def protein_target
    kg = @user.weigh_ins.order(measured_on: :desc).first&.weight_kg || @user.profile&.start_weight_kg
    return unless kg

    (kg.to_f * PROTEIN_G_PER_KG.fetch(@user.profile&.goal_type, 1.2)).round
  end

  def frequent_meals
    @user.meal_logs.where(eaten_on: (@date - WINDOW_DAYS + 1)..@date).group("lower(name)").order(Arel.sql("count(*) desc")).limit(3).count.keys
  end
end
