# Measured AI cost per plan from the usage rows (cost_micros is computed from real token counts at call time).
# Answers: what does a free user cost, what does a premium user cost, and how many free users can one subscriber carry.
class CoachCostReport
  MICROS = 1_000_000.0
  GROUPS = %w[free premium unknown].freeze # rows from before plans were recorded are "unknown"

  def initialize(days: 30, now: Time.current, price_monthly: 9.99, store_fee: 0.15)
    @days = days
    @since = now - days.days
    @price_monthly = price_monthly.to_f
    @store_fee = store_fee.to_f
  end

  def call
    rows = CoachUsage.where(created_at: @since..)
    plans = GROUPS.index_with { |g| plan_stats(rows.where(plan: g == "unknown" ? nil : g)) }.reject { |_, v| v[:calls].zero? }

    {
      days: @days,
      plans: plans,
      by_purpose: breakdown(rows, :purpose),
      by_model: breakdown(rows, :model),
      economics: economics(plans)
    }
  end

  def to_text
    r = call
    lines = [ "AI cost report: last #{r[:days]} days (measured from recorded token usage)", "" ]
    if r[:plans].empty?
      lines << "No usage recorded in this period."
      return lines.join("\n")
    end

    r[:plans].each do |plan, s|
      lines << "#{plan.upcase}: #{s[:users]} users, #{s[:calls]} calls, #{money(s[:total_usd])} total"
      lines << "  per user (period): avg #{money(s[:avg_usd_per_user])}, p90 #{money(s[:p90_usd_per_user])}, max #{money(s[:max_usd_per_user])}"
      lines << "  per user per 30 days (projected): #{money(s[:projected_usd_per_user_30d])}"
      lines << "  per active user-day: #{money(s[:avg_usd_per_active_day])}"
      lines << "  prompt cache hit rate: #{(s[:cache_hit_rate] * 100).round}% of input tokens"
      lines << "  tokens: #{s[:input_tokens]} in, #{s[:output_tokens]} out, #{s[:cache_read_tokens]} cache-read, #{s[:cache_write_tokens]} cache-write"
      lines << ""
    end

    lines << "By purpose:"
    r[:by_purpose].each { |k, v| lines << "  #{k.ljust(14)} #{v[:calls].to_s.rjust(6)} calls  #{money(v[:total_usd]).rjust(10)}  (#{money(v[:avg_usd_per_call], 4)}/call)" }
    lines << "By model:"
    r[:by_model].each { |k, v| lines << "  #{k.ljust(20)} #{v[:calls].to_s.rjust(6)} calls  #{money(v[:total_usd]).rjust(10)}  (#{money(v[:avg_usd_per_call], 4)}/call)" }

    e = r[:economics]
    lines << ""
    lines << "Economics (assumed price #{money(e[:price_monthly])}/month, store fee #{(e[:store_fee] * 100).round}%: net #{money(e[:net_per_subscriber_monthly])}):"
    lines << "  premium margin per subscriber/month: #{e[:premium_margin_monthly].nil? ? 'n/a (no premium usage yet)' : money(e[:premium_margin_monthly])}"
    lines << "  free users one subscriber can carry: #{e[:free_users_per_subscriber].nil? ? 'n/a (no free usage yet)' : e[:free_users_per_subscriber].round}"
    lines.join("\n")
  end

  private

  def plan_stats(scope)
    totals = scope.pick(Arel.sql("COUNT(*)"), Arel.sql("COALESCE(SUM(cost_micros),0)"), Arel.sql("COALESCE(SUM(input_tokens),0)"),
                        Arel.sql("COALESCE(SUM(output_tokens),0)"), Arel.sql("COALESCE(SUM(cache_read_tokens),0)"), Arel.sql("COALESCE(SUM(cache_creation_tokens),0)"))
    calls, micros, input, output, cache_read, cache_write = totals.map(&:to_i)
    per_user = scope.group(:user_id).sum(:cost_micros).values.map { |m| m / MICROS }.sort
    active_days = scope.group(:user_id, Arel.sql("DATE(created_at)")).count.size
    users = per_user.size
    total_usd = micros / MICROS

    {
      users: users, calls: calls, total_usd: total_usd,
      avg_usd_per_user: users.zero? ? 0.0 : total_usd / users,
      p90_usd_per_user: percentile(per_user, 0.9), max_usd_per_user: per_user.last || 0.0,
      projected_usd_per_user_30d: users.zero? ? 0.0 : (total_usd / users) * (30.0 / @days),
      avg_usd_per_active_day: active_days.zero? ? 0.0 : total_usd / active_days,
      input_tokens: input, output_tokens: output, cache_read_tokens: cache_read, cache_write_tokens: cache_write,
      # Share of all input tokens served from the prompt cache (input_tokens counts only the uncached part).
      cache_hit_rate: (input + cache_read + cache_write).zero? ? 0.0 : cache_read.to_f / (input + cache_read + cache_write)
    }
  end

  def breakdown(rows, column)
    rows.group(column).pluck(column, Arel.sql("COUNT(*)"), Arel.sql("SUM(cost_micros)")).sort_by { |_, _, m| -m.to_i }.to_h do |key, calls, micros|
      [ key, { calls: calls, total_usd: micros.to_i / MICROS, avg_usd_per_call: calls.zero? ? 0.0 : micros.to_i / MICROS / calls } ]
    end
  end

  def economics(plans)
    net = @price_monthly * (1 - @store_fee)
    premium = plans["premium"]
    free = plans["free"]
    free_cost = free&.fetch(:projected_usd_per_user_30d)
    {
      price_monthly: @price_monthly, store_fee: @store_fee, net_per_subscriber_monthly: net,
      premium_margin_monthly: premium && net - premium[:projected_usd_per_user_30d],
      free_users_per_subscriber: free_cost && free_cost.positive? ? [ (net - (premium&.fetch(:projected_usd_per_user_30d) || 0)) / free_cost, 0 ].max : nil
    }
  end

  def percentile(sorted, q)
    return 0.0 if sorted.empty?

    sorted[[ (sorted.size * q).ceil - 1, 0 ].max]
  end

  def money(usd, digits = 2) = format("$%.#{digits}f", usd)
end
