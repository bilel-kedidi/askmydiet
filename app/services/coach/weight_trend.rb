module Coach
  # Where the straight line from the starting weight to the target (reached on the target date) puts the user today, and how far
  # ahead or behind it they are. The line starts the day the profile was created, as the app's onboarding chart does.
  class WeightTrend
    def initialize(user, today: user.today)
      @user = user
      @today = today
    end

    # One sentence for the coach, or nil without a weigh-in, a goal date, or for a maintain goal.
    def sentence
      p = @user.profile
      latest = @user.weigh_ins.order(measured_on: :desc).first
      return unless latest && p&.start_weight_kg && p.target_weight_kg && p.target_date && p.goal_type != "maintain"

      began = p.created_at.in_time_zone(@user.time_zone).to_date
      span = (p.target_date - began).to_f
      return unless span.positive?

      frac = ((@today - began).to_f / span).clamp(0.0, 1.0)
      expected = p.start_weight_kg.to_f + (p.target_weight_kg.to_f - p.start_weight_kg.to_f) * frac
      ahead = (p.goal_type == "gain" ? latest.weight_kg.to_f - expected : expected - latest.weight_kg.to_f).round(1)
      since_start = (latest.weight_kg.to_f - p.start_weight_kg.to_f).round(1)
      "Progress: #{since_start} kg since the start (#{p.start_weight_kg.to_f} kg). The steady line to #{p.target_weight_kg.to_f} kg by #{p.target_date} " \
        "expects #{expected.round(1)} kg today, so the user is #{ahead.abs} kg #{ahead >= 0 ? 'ahead of' : 'behind'} it."
    end
  end
end
