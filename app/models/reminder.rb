class Reminder < ApplicationRecord
  KINDS = %w[meal workout weigh_in water].freeze
  # A reminder still fires if the job runs up to this late (job backlog, deploy, etc.).
  GRACE = 10.minutes

  belongs_to :user

  scope :enabled, -> { where(enabled: true) }

  # Reminders created for a user once their plan is ready: lunch and dinner, with a nudge to photograph the plate.
  DEFAULT_MEALS = { "lunch" => "12:30", "dinner" => "19:30" }.freeze

  validates :kind, inclusion: { in: KINDS }
  validates :meal_type, inclusion: { in: MealLog::MEAL_TYPES }, allow_nil: true
  validates :meal_type, absence: true, unless: -> { kind == "meal" }
  validate :days_of_week_valid

  def self.create_defaults_for!(user)
    return [] if user.reminders.where(kind: "meal").exists?

    DEFAULT_MEALS.map { |meal_type, time| user.reminders.create!(kind: "meal", meal_type: meal_type, local_time: time) }
  end

  def default_title
    I18n.with_locale(user.locale) { I18n.t(meal_type ? "server.reminders.meal_photo.#{meal_type}.title" : "server.reminders.#{kind}") }
  end

  # The body only accompanies the default title; a custom message stands alone.
  def default_body
    return unless meal_type && title.blank?

    I18n.with_locale(user.locale) { I18n.t("server.reminders.meal_photo.body") }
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
