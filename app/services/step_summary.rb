# The last seven days of phone steps against the user's own daily goal. Steps only come from Apple Health or Health
# Connect (synced by the app); a day with nothing synced is nil, not zero. In wellbeing mode there is no goal, so the
# screen never pushes anyone to move more.
class StepSummary
  DAYS = 7

  def initialize(user, date: user.today)
    @user = user
    @date = date
  end

  def call
    from = @date - (DAYS - 1)
    synced = @user.health_connected? ? @user.daily_activities.between(from, @date).pluck(:date, :steps).to_h : {}
    days = (from..@date).map { |d| { date: d, steps: synced[d] } }
    target = @user.coach_safety_mode? ? nil : @user.profile&.step_target

    {
      connected: @user.health_connected?,
      target: target,
      today: synced[@date],
      average: average(days),
      days_reached: target && days.count { |d| d[:steps].to_i >= target },
      days: days
    }
  end

  private

  # Today is still running, so it only counts when it is the only day with steps.
  def average(days)
    counted = days.select { |d| d[:steps].to_i.positive? }
    finished = counted.reject { |d| d[:date] == @date }
    counted = finished if finished.any?
    counted.empty? ? nil : (counted.sum { |d| d[:steps] } / counted.size.to_f).round
  end
end
