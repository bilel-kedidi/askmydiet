# Everything the challenges screen shows: the running challenge with its days, what can be started and the badges won.
# Challenges only reward habits (logging, water, steps), so they stay open in wellbeing mode.
class ChallengeBoard
  def initialize(user)
    @user = user
    @today = user.today
  end

  def call
    active = @user.challenges.active.first&.settle!(@today)
    active = nil if active&.closed_at

    {
      available: true,
      active: active && progress(active),
      catalog: Challenge::CATALOG.values.map { |d| { key: d.key, length: d.length, goal: d.goal, needs_health: d.key == "steps" && !@user.health_connected? } },
      completed: @user.challenges.completed.order(completed_on: :desc, created_at: :desc).limit(20).map { |c| { key: c.key, completed_on: c.completed_on } }
    }
  end

  private

  def progress(challenge)
    d = challenge.definition
    done = challenge.done_dates(@today).to_set
    open_days = (@today..challenge.ends_on).count { |day| !done.include?(day) }
    {
      id: challenge.id, key: challenge.key, started_on: challenge.started_on, ends_on: challenge.ends_on,
      length: d.length, goal: d.goal, threshold: challenge.threshold,
      done_days: done.size, today_done: done.include?(@today),
      days_left: (challenge.ends_on - @today).to_i + 1,
      reachable: done.size + open_days >= d.goal,
      days: (challenge.started_on..challenge.ends_on).map { |day| { date: day, done: day > @today ? nil : done.include?(day) } }
    }
  end
end
