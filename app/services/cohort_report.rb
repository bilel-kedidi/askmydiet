# Weekly signup cohorts for the admin dashboard: how many signed up, started logging, came back in week 2 / week 5,
# started a trial and bought after it. Retention only counts users old enough for the window to have passed.
class CohortReport
  D7 = (7..13)
  D30 = (30..36)

  def initialize(weeks: 8, now: Time.current)
    @weeks = weeks
    @now = now
  end

  def call
    first = @now.beginning_of_week - (@weeks - 1).weeks
    (0...@weeks).map { |i| cohort(first + i.weeks) }.reverse
  end

  private

  def cohort(start)
    users = User.where(created_at: start...(start + 1.week))
    d7 = users.where(created_at: ..(@now - (D7.last + 1).days))
    d30 = users.where(created_at: ..(@now - (D30.last + 1).days))
    trials = users.where("trial_ends_at IS NOT NULL OR trial_converted_at IS NOT NULL")

    {
      week: start.to_date,
      signups: users.count,
      activated: users.where(id: MealLog.select(:user_id)).count,
      d7_eligible: d7.count, d7_retained: retained(d7, D7),
      d30_eligible: d30.count, d30_retained: retained(d30, D30),
      trials: trials.count, converted: trials.where.not(trial_converted_at: nil).count,
      paying: users.where(plan: "premium", trial_ends_at: nil).where("plan_expires_at IS NULL OR plan_expires_at > ?", @now)
                   .where.not(id: CoachLink.select(:user_id)).count
    }
  end

  def retained(users, days)
    users.where("EXISTS (SELECT 1 FROM meal_logs m WHERE m.user_id = users.id AND m.eaten_on BETWEEN users.created_at::date + ?::integer AND users.created_at::date + ?::integer)", days.first, days.last).count
  end
end
