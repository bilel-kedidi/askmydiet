# A habit challenge: do something on enough days of a window. A missed day never resets it. Only habits are rewarded:
# there are deliberately no weight-loss, calorie-cutting or longer-fasting challenges. Progress is read from what the
# user already logs, so there is nothing to tick off by hand.
class Challenge < ApplicationRecord
  Definition = Data.define(:key, :length, :goal)

  CATALOG = [
    Definition.new("log_meals", 7, 5),
    Definition.new("water", 7, 5),
    Definition.new("steps", 14, 10),
    Definition.new("habit", 21, 16)
  ].index_by(&:key).freeze

  belongs_to :user

  scope :active, -> { where(closed_at: nil) }
  scope :completed, -> { where.not(completed_on: nil) }

  validates :key, inclusion: { in: CATALOG.keys }
  validates :started_on, presence: true

  def definition = CATALOG.fetch(key)
  def ends_on = started_on + (definition.length - 1)

  # The dates in the window, up to `today`, on which the habit was done.
  def done_dates(today = user.today)
    range = started_on..[ ends_on, today ].min
    case key
    when "log_meals" then user.meal_logs.where(eaten_on: range).distinct.pluck(:eaten_on)
    when "water" then user.water_logs.where(logged_on: range).group(:logged_on).sum(:amount_ml).select { |_, ml| ml >= threshold.to_i }.keys
    when "steps" then user.daily_activities.where(date: range).where(steps: threshold.to_i..).pluck(:date)
    else any_log_dates(range)
    end.sort
  end

  # Closes the challenge once the goal is met or the window has passed. Safe to call on every read.
  def settle!(today = user.today)
    return self if closed_at

    done = done_dates(today)
    if done.size >= definition.goal
      update!(completed_on: done[definition.goal - 1], closed_at: Time.current)
    elsif today > ends_on
      update!(closed_at: Time.current)
    end
    self
  end

  private

  def any_log_dates(range)
    user.meal_logs.where(eaten_on: range).distinct.pluck(:eaten_on) |
      user.water_logs.where(logged_on: range).distinct.pluck(:logged_on) |
      user.workout_logs.done.where(performed_on: range).distinct.pluck(:performed_on) |
      user.weigh_ins.where(measured_on: range, source: "manual").distinct.pluck(:measured_on)
  end
end
