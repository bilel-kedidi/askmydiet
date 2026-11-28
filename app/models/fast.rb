# One fasting window. A fast is running while ended_at is nil; the countdown is derived from started_at + target_hours,
# so nothing has to tick on the server.
class Fast < ApplicationRecord
  # protocol => fasting hours. The free plan gets the gentle, well-known windows; premium adds the longer ones and a
  # custom length.
  FREE_PROTOCOLS = { "12_12" => 12, "14_10" => 14, "16_8" => 16 }.freeze
  PREMIUM_PROTOCOLS = { "18_6" => 18, "20_4" => 20, "omad" => 23 }.freeze
  PROTOCOLS = FREE_PROTOCOLS.merge(PREMIUM_PROTOCOLS).merge("custom" => nil).freeze
  CUSTOM_RANGE = 1..72
  # While wellbeing mode is on, fasts stay within a normal overnight-plus-breakfast gap: no long fasts.
  WELLBEING_MAX_HOURS = 14
  CLOCK_SKEW = 2.minutes # a phone clock may run slightly ahead of the server
  # A meal logged this soon after the start is most likely the last one before the fast.
  MEAL_GRACE = 1.hour

  belongs_to :user

  scope :active, -> { where(ended_at: nil) }
  scope :finished, -> { where.not(ended_at: nil) }

  validates :protocol, inclusion: { in: PROTOCOLS.keys }
  validates :target_hours, numericality: { only_integer: true, in: CUSTOM_RANGE }
  validates :started_at, presence: true
  validate :ended_after_started

  before_validation { self.started_at ||= Time.current }
  # The API sends times in whole seconds; keeping the fraction would make "end at my goal time" land just short of it.
  before_validation { self.started_at = started_at&.change(usec: 0) }
  before_validation { self.target_hours ||= PROTOCOLS[protocol] }

  def self.premium_protocol?(protocol) = PREMIUM_PROTOCOLS.key?(protocol) || protocol == "custom"
  def self.too_long_for_wellbeing?(hours) = hours.to_i > WELLBEING_MAX_HOURS

  def goal_at = started_at + target_hours.hours
  def active? = ended_at.nil?
  def elapsed_seconds(now = Time.current) = [ ((ended_at || now) - started_at).to_i, 0 ].max
  # One second of slack for fasts saved before times were rounded to the second.
  def completed? = elapsed_seconds >= target_hours * 3600 - 1

  # When a meal was first logged during this fast, or nil. Only meals logged for the same day they were typed in count,
  # so filling in an earlier day says nothing about now. It is only ever used to ask the user, never to end the fast.
  def meal_logged_during(time_zone)
    zone = ActiveSupport::TimeZone[time_zone] || ActiveSupport::TimeZone["UTC"]
    user.meal_logs.where("logged_at > ?", started_at + MEAL_GRACE).order(:logged_at).limit(20)
        .find { |meal| meal.eaten_on == meal.logged_at.in_time_zone(zone).to_date }&.logged_at
  end

  private

  def ended_after_started
    errors.add(:ended_at, :invalid) if ended_at && started_at && ended_at < started_at
    errors.add(:ended_at, :invalid) if ended_at_changed? && ended_at && ended_at > Time.current + CLOCK_SKEW
  end
end
