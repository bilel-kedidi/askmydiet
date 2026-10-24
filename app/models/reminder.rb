class Reminder < ApplicationRecord
  KINDS = %w[meal workout weigh_in water].freeze
  # A reminder still fires if the job runs up to this late (job backlog, deploy, etc.).
  GRACE = 10.minutes

  belongs_to :user

  scope :enabled, -> { where(enabled: true) }

  validates :kind, inclusion: { in: KINDS }
  validate :days_of_week_valid

  def default_title
    { "meal" => "Time to log your meal", "workout" => "Workout time", "weigh_in" => "Time to weigh in", "water" => "Time for a glass of water" }.fetch(kind)
  end

  # Due when today (in the user's time zone) is a selected weekday, local_time has passed
  # within GRACE, and it hasn't fired yet today.
  def local_time_at(now)
    zone = ActiveSupport::TimeZone[user.time_zone] || ActiveSupport::TimeZone["UTC"]
    now.in_time_zone(zone)
  end

  def due?(now = Time.current)
    local = local_time_at(now)
    return false if last_sent_on == local.to_date
    return false unless days_of_week.include?(local.wday)

    scheduled = local.change(hour: local_time.hour, min: local_time.min, sec: 0)
    scheduled <= local && local - scheduled <= GRACE
  end

  private

  def days_of_week_valid
    return if days_of_week.present? && days_of_week.all? { |d| (0..6).cover?(d) }

    errors.add(:days_of_week, "must contain values between 0 (Sunday) and 6 (Saturday)")
  end
end
