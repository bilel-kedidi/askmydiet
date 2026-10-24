module Coach
  class RateLimited < StandardError
    attr_reader :reason, :retry_after

    def initialize(reason, retry_after)
      @reason = reason
      @retry_after = retry_after
      super("Coach limit reached (#{reason})")
    end
  end

  # Per-user limits to control cost: burst, daily messages and daily spend (all DB-backed, user-local day).
  class RateLimiter
    BURST = Integer(ENV.fetch("COACH_BURST_PER_MINUTE", 6))
    DAILY_MESSAGES = Integer(ENV.fetch("COACH_DAILY_MESSAGES", 50))
    DAILY_COST_MICROS = Integer(ENV.fetch("COACH_DAILY_COST_MICROS", 1_500_000)) # $1.50

    def initialize(user, now: Time.current)
      @user = user
      @now = now
    end

    def check!
      raise RateLimited.new("burst", 30) if user_messages.where(created_at: (@now - 1.minute)..).count >= BURST
      raise RateLimited.new("daily_messages", seconds_until_tomorrow) if status[:messages_today] >= DAILY_MESSAGES
      raise RateLimited.new("daily_budget", seconds_until_tomorrow) if status[:cost_micros_today] >= DAILY_COST_MICROS
    end

    def status
      @status ||= {
        messages_today: user_messages.where(created_at: day_start..).count,
        messages_limit: DAILY_MESSAGES,
        cost_micros_today: CoachUsage.where(user: @user).since(day_start).sum(:cost_micros),
        cost_micros_limit: DAILY_COST_MICROS,
        tokens_today: CoachUsage.where(user: @user).since(day_start).sum("input_tokens + output_tokens")
      }
    end

    def budget_left? = status[:cost_micros_today] < DAILY_COST_MICROS

    private

    def zone = ActiveSupport::TimeZone[@user.time_zone] || ActiveSupport::TimeZone["UTC"]
    def day_start = @now.in_time_zone(zone).beginning_of_day
    def seconds_until_tomorrow = (day_start + 1.day - @now).to_i

    def user_messages
      Message.joins(:conversation).where(conversations: { user_id: @user.id }, role: "user")
    end
  end
end
