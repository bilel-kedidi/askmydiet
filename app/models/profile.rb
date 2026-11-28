class Profile < ApplicationRecord
  CALORIE_FLOOR = Integer(ENV.fetch("CALORIE_FLOOR", 1200))
  MAX_WEEKLY_LOSS_KG = 1.0
  MAX_WEEKLY_GAIN_KG = 0.5
  MAX_TARGET_BMI = 25.0 # when gaining
  GOAL_TYPES = %w[lose maintain gain].freeze
  MIN_TARGET_BMI = 18.5
  MIN_AGE = 18 # plans are for adults
  SEXES = %w[female male].freeze
  # A logged day with food but under this many kcal is too little to live on: the app and the coach encourage eating more.
  LOW_INTAKE_KCAL = 700
  DEFAULT_STEP_TARGET = 8000 # a starting point the user can change, not a health recommendation
  ACTIVITY_LEVELS = %w[sedentary light moderate active very_active].freeze

  belongs_to :user

  validates :goal_type, inclusion: { in: GOAL_TYPES }
  validates :sex, inclusion: { in: SEXES }, allow_nil: true
  validates :activity_level, inclusion: { in: ACTIVITY_LEVELS }, allow_nil: true
  validates :height_cm, numericality: { greater_than: 100, less_than: 250 }, allow_nil: true
  validates :start_weight_kg, :target_weight_kg, numericality: { greater_than: 30, less_than: 400 }, allow_nil: true
  validates :daily_calorie_target, numericality: { only_integer: true, greater_than_or_equal_to: CALORIE_FLOOR, less_than_or_equal_to: 6000 },
                                   allow_nil: true
  validates :daily_water_target_ml, numericality: { only_integer: true, greater_than_or_equal_to: 500, less_than_or_equal_to: 6000 }, allow_nil: true
  validates :daily_step_target, numericality: { only_integer: true, greater_than_or_equal_to: 1000, less_than_or_equal_to: 50_000 }, allow_nil: true
  validate :adult
  validate :gentle_in_wellbeing_mode
  validate :target_matches_goal
  validate :target_bmi_is_healthy
  validate :target_pace_is_safe

  def step_target = daily_step_target || DEFAULT_STEP_TARGET

  # ~35 ml per kg of body weight, rounded to 50 ml and kept in a sensible range, unless the user set their own.
  def water_target_ml
    return daily_water_target_ml if daily_water_target_ml

    weight = user.weigh_ins.order(measured_on: :desc).first&.weight_kg || start_weight_kg
    return 2000 unless weight

    ((weight.to_f * 35 / 50).round * 50).clamp(1500, 4000)
  end

  def age(on: user.today)
    return unless birth_date

    years = on.year - birth_date.year
    years -= 1 if on < birth_date + years.years
    years
  end

  # A change that pushes towards eating less or losing faster: a lower calorie target, switching to a weight-loss goal,
  # a lower target weight or an earlier target date.
  def tightens_diet?
    return false unless persisted?

    lower = ->(attr) { attribute_changed?(attr) && self[attr] && attribute_was(attr) && self[attr] < attribute_was(attr) }
    lower.(:daily_calorie_target) || (goal_type_changed? && goal_type == "lose") ||
      (goal_type == "lose" && (lower.(:target_weight_kg) || lower.(:target_date)))
  end

  private

  # Wellbeing mode never lets the plan get stricter, from the app, a coach suggestion or anywhere else.
  def gentle_in_wellbeing_mode
    errors.add(:base, :wellbeing_paused, message: I18n.t("server.wellbeing.goal_paused")) if user&.coach_safety_mode? && tightens_diet?
  end

  def adult
    return unless birth_date

    errors.add(:birth_date, "must be a date that makes you at least #{MIN_AGE}") if age.nil? || age < MIN_AGE || age > 110
  end

  def target_matches_goal
    return unless start_weight_kg && target_weight_kg

    case goal_type
    when "lose" then errors.add(:target_weight_kg, "must be below your current weight to lose weight") unless target_weight_kg < start_weight_kg
    when "gain" then errors.add(:target_weight_kg, "must be above your current weight to gain weight") unless target_weight_kg > start_weight_kg
    when "maintain" then errors.add(:target_weight_kg, "must match your current weight when maintaining") unless (target_weight_kg - start_weight_kg).abs <= 0.05
    end
  end

  def target_bmi_is_healthy
    return unless height_cm && target_weight_kg

    bmi = target_weight_kg / ((height_cm / 100.0)**2)
    case goal_type
    when "lose" then errors.add(:target_weight_kg, "would give a BMI below #{MIN_TARGET_BMI}") if bmi < MIN_TARGET_BMI
    when "gain" then errors.add(:target_weight_kg, "would give a BMI above #{MAX_TARGET_BMI.to_i}") if bmi > MAX_TARGET_BMI
    end
  end

  def target_pace_is_safe
    return unless start_weight_kg && target_weight_kg && target_date && goal_type != "maintain"

    weeks = (target_date - user.today).to_f / 7
    return errors.add(:target_date, "must be in the future") if weeks <= 0

    rate = (target_weight_kg - start_weight_kg).abs / weeks
    max = goal_type == "gain" ? MAX_WEEKLY_GAIN_KG : MAX_WEEKLY_LOSS_KG
    errors.add(:target_date, "requires #{goal_type == 'gain' ? 'gaining' : 'losing'} more than #{max} kg/week") if rate > max
  end
end
