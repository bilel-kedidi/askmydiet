# One fasting window. A fast is running while ended_at is nil; the countdown is derived from started_at + target_hours,
# so nothing has to tick on the server.
class Fast < ApplicationRecord
  # protocol => fasting hours. The free plan gets the gentle, well-known windows; premium adds the longer ones and a
  # custom length.
  FREE_PROTOCOLS = { "12_12" => 12, "14_10" => 14, "16_8" => 16 }.freeze
  PREMIUM_PROTOCOLS = { "18_6" => 18, "20_4" => 20, "omad" => 23 }.freeze
  PROTOCOLS = FREE_PROTOCOLS.merge(PREMIUM_PROTOCOLS).merge("custom" => nil).freeze
  CUSTOM_RANGE = 1..72

  belongs_to :user

  scope :active, -> { where(ended_at: nil) }
  scope :finished, -> { where.not(ended_at: nil) }

  validates :protocol, inclusion: { in: PROTOCOLS.keys }
  validates :target_hours, numericality: { only_integer: true, in: CUSTOM_RANGE }
  validates :started_at, presence: true
  validate :ended_after_started

  before_validation { self.started_at ||= Time.current }
  before_validation { self.target_hours ||= PROTOCOLS[protocol] }

  def self.premium_protocol?(protocol) = PREMIUM_PROTOCOLS.key?(protocol) || protocol == "custom"

  def goal_at = started_at + target_hours.hours
  def active? = ended_at.nil?
  def elapsed_seconds(now = Time.current) = [ ((ended_at || now) - started_at).to_i, 0 ].max
  def completed? = elapsed_seconds >= target_hours * 3600

  private

  def ended_after_started
    errors.add(:ended_at, :invalid) if ended_at && started_at && ended_at < started_at
  end
end
