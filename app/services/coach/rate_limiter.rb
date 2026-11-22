module Coach
  class RateLimited < StandardError
    attr_reader :reason, :retry_after, :upgrade

    # `upgrade` is true when moving to a higher plan would lift the limit that was hit.
    def initialize(reason, retry_after, upgrade: false)
      @reason = reason
      @retry_after = retry_after
      @upgrade = upgrade
      super("Coach limit reached (#{reason})")
    end
  end

  # Per-user limits to control cost: burst, daily messages and daily spend (all DB-backed, user-local day).
  class RateLimiter
    BURST = Integer(ENV.fetch("COACH_BURST_PER_MINUTE", 6))
    ESTIMATE_BURST = Integer(ENV.fetch("MEAL_ESTIMATE_BURST_PER_MINUTE", 6))
    # Premium defaults, kept as constants for convenience; the limits that apply come from the user's plan.
    DAILY_MESSAGES = PlanLimits.for_plan("premium").coach_messages_per_day
    ESTIMATES_PER_DAY = PlanLimits.for_plan("premium").estimates_per_day
    DAILY_COST_MICROS = PlanLimits.for_plan("premium").daily_cost_micros

    def initialize(user, now: Time.current)
      @user = user
      @now = now
      @limits = PlanLimits.for(user)
    end

    attr_reader :limits

    def check!
      raise RateLimited.new("burst", 30) if user_messages.where(created_at: (@now - 1.minute)..).count >= BURST
      raise RateLimited.new("daily_messages", seconds_until_tomorrow, upgrade: upgradable?) if status[:messages_today] >= limits.coach_messages_per_day
      raise RateLimited.new("daily_budget", seconds_until_tomorrow, upgrade: upgradable?) if status[:cost_micros_today] >= limits.daily_cost_micros
    end

    # Meal estimates share the daily spend cap with the coach but have their own counters.
    def check_estimate!
      raise RateLimited.new("burst", 30) if estimate_usage.where(created_at: (@now - 1.minute)..).count >= ESTIMATE_BURST
      raise RateLimited.new("daily_estimates", seconds_until_tomorrow, upgrade: upgradable?) if status[:estimates_today] >= limits.estimates_per_day
      raise RateLimited.new("daily_budget", seconds_until_tomorrow, upgrade: upgradable?) unless budget_left?
    end

    def status
      @status ||= {
        messages_today: user_messages.where(created_at: day_start..).count,
        messages_limit: limits.coach_messages_per_day,
        estimates_today: estimate_usage.since(day_start).count,
        estimates_limit: limits.estimates_per_day,
        cost_micros_today: CoachUsage.where(user: @user).since(day_start).sum(:cost_micros),
        cost_micros_limit: limits.daily_cost_micros,
        tokens_today: CoachUsage.where(user: @user).since(day_start).sum("input_tokens + output_tokens")
      }
    end

    # The model that answers the coach message being processed (already saved, so it counts towards today's total):
    # premium users get the full model up to the daily threshold, then the cheaper fallback model.
    def coach_model
      threshold = limits.full_model_messages_per_day
      return limits.coach_model unless threshold && limits.coach_fallback_model && status[:messages_today] > threshold

      limits.coach_fallback_model
    end

    def budget_left? = status[:cost_micros_today] < limits.daily_cost_micros

    private

    def upgradable? = !limits.premium? || limits.trial == true
    def estimate_usage = CoachUsage.where(user: @user, purpose: "meal_estimate")

    def zone = ActiveSupport::TimeZone[@user.time_zone] || ActiveSupport::TimeZone["UTC"]
    def day_start = @now.in_time_zone(zone).beginning_of_day
    def seconds_until_tomorrow = (day_start + 1.day - @now).to_i

    def user_messages
      Message.joins(:conversation).where(conversations: { user_id: @user.id }, role: "user")
    end
  end
end
