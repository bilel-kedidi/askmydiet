# What each plan includes, including which model it gets (free defaults to the cheapest model). Everything is overridable per environment so limits can be tuned without a deploy
# of code. The numbers cap what a user can cost: the daily spend cap applies on top of the message counts.
class PlanLimits
  PLANS = %w[free premium].freeze

  Limits = Struct.new(:plan, :coach_messages_per_day, :estimates_per_day, :daily_cost_micros, :ai_checkins, :ads,   :coach_model, :coach_fallback_model, :full_model_messages_per_day, :estimate_model, :trial, keyword_init: true) do
    def premium? = plan == "premium"
  end

  def self.for(user) = user.trial? ? trial : for_plan(user.effective_plan)

  def self.for_plan(plan)
    case plan
    when "premium"
      Limits.new(plan: "premium", ai_checkins: true, ads: false,
                 coach_model: ENV.fetch("COACH_MODEL", "claude-sonnet-5-5"),
                 # Past this many coach messages in a day, premium users are answered by the cheaper model.
                 coach_fallback_model: ENV.fetch("PREMIUM_COACH_FALLBACK_MODEL", "claude-haiku-5-5"),
                 full_model_messages_per_day: int("PREMIUM_FULL_MODEL_MESSAGES_PER_DAY", 15),
                 estimate_model: ENV.fetch("MEAL_ESTIMATE_MODEL", "claude-sonnet-5-5"),
                 coach_messages_per_day: int("COACH_DAILY_MESSAGES", 50),
                 estimates_per_day: int("MEAL_ESTIMATES_PER_DAY", 30),
                 daily_cost_micros: int("COACH_DAILY_COST_MICROS", 1_500_000)) # $1.50
    else
      Limits.new(plan: "free", ai_checkins: false, ads: true,
                 coach_model: ENV.fetch("FREE_COACH_MODEL", "claude-haiku-5-5"),
                 estimate_model: ENV.fetch("FREE_MEAL_ESTIMATE_MODEL", "claude-haiku-5-5"),
                 coach_messages_per_day: int("FREE_COACH_MESSAGES_PER_DAY", 3),
                 estimates_per_day: int("FREE_MEAL_ESTIMATES_PER_DAY", 1),
                 daily_cost_micros: int("FREE_DAILY_COST_MICROS", 300_000)) # $0.30
    end
  end

  # The signup trial: premium features and the full coach model, but small daily caps and the cheap model for photo
  # analysis, so an abusive or unconverted trial stays cheap (about $0.30 a day at most).
  def self.trial
    Limits.new(plan: "premium", trial: true, ai_checkins: true, ads: false,
               coach_model: ENV.fetch("COACH_MODEL", "claude-sonnet-5-5"),
               estimate_model: ENV.fetch("TRIAL_MEAL_ESTIMATE_MODEL", "claude-haiku-5-5"),
               coach_messages_per_day: int("TRIAL_COACH_MESSAGES_PER_DAY", 10),
               estimates_per_day: int("TRIAL_MEAL_ESTIMATES_PER_DAY", 5),
               daily_cost_micros: int("TRIAL_DAILY_COST_MICROS", 300_000))
  end

  def self.int(name, default) = Integer(ENV.fetch(name, default))
  private_class_method :int
end
