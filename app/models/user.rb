class User < ApplicationRecord
  UNIT_SYSTEMS = %w[metric imperial].freeze
  LOCALES = %w[en fr uk de es it tr].freeze
  HEALTH_SOURCES = %w[apple_health health_connect].freeze

  has_secure_password
  has_many :sessions, dependent: :destroy
  has_one :profile, dependent: :destroy
  has_many :plan_items, dependent: :destroy
  has_many :meal_logs, dependent: :destroy
  has_many :workout_logs, dependent: :destroy
  has_many :weigh_ins, dependent: :destroy
  has_many :water_logs, dependent: :destroy
  has_many :daily_activities, dependent: :destroy
  has_many :devices, dependent: :destroy
  has_many :reminders, dependent: :destroy
  has_many :conversations, dependent: :destroy
  has_many :plan_change_proposals, dependent: :destroy
  has_many :recipes, dependent: :destroy
  has_many :saved_foods, dependent: :destroy
  has_many :progress_photos, dependent: :destroy
  has_many :coach_usages, dependent: :destroy
  has_many :coach_checkins, dependent: :destroy
  has_many :waist_measurements, dependent: :destroy
  has_many :fasts, dependent: :destroy
  has_many :challenges, dependent: :destroy
  has_many :ai_requests, dependent: :delete_all
  has_one :coach_link, dependent: :destroy
  has_one :nutritionist, through: :coach_link

  normalizes :email, with: ->(email) { email.strip.downcase }
  # Device languages arrive as "fr-FR", "uk_UA", "de-AT"...; anything we don't support falls back to English.
  normalizes :locale, with: ->(locale) { locale.to_s.tr("_", "-").split("-").first.to_s.downcase.then { |l| LOCALES.include?(l) ? l : "en" } }

  validates :email, presence: true, uniqueness: true, format: { with: URI::MailTo::EMAIL_REGEXP }
  validates :password, length: { minimum: 8 }, allow_nil: true
  validates :unit_system, inclusion: { in: UNIT_SYSTEMS }
  validates :locale, inclusion: { in: LOCALES }
  validates :plan, inclusion: { in: PlanLimits::PLANS }
  validates :health_source, inclusion: { in: HEALTH_SOURCES }, allow_nil: true
  validate :time_zone_must_exist

  after_create { create_profile! }

  # The user's local calendar date; all "today" logic goes through here.
  def today
    Time.use_zone(time_zone) { Time.zone.today }
  end

  SAFETY_MODE_DURATION = 14.days

  def email_confirmed? = email_confirmed_at.present?

  # A premium plan with an expiry lapses back to free automatically; no expiry means it is open-ended.
  def effective_plan
    return "premium" if sponsored?

    plan == "premium" && (plan_expires_at.nil? || plan_expires_at.future?) ? "premium" : "free"
  end

  # Premium paid for by the user's nutritionist: lasts while they are linked and the nutritionist's own plan is active.
  def sponsored? = (nutritionist&.active? && coach_link&.active?) || false

  # Linked to a nutritionist whose sponsored Premium for this client has run out: they renew through the nutritionist.
  def sponsor_expired? = coach_link.present? && !coach_link.active?

  def premium? = effective_plan == "premium"

  # Ads are for free plans only, can be switched off globally (ADS_ENABLED=false), are never shown to users who connected
  # a health platform (Apple's health-data rules), and are never shown while the user is in wellbeing mode: weight-loss or diet advertising is the wrong thing to put in front of someone struggling.
  def show_ads?
    ENV.fetch("ADS_ENABLED", "true") != "false" && PlanLimits.for(self).ads && !coach_safety_mode? && !health_connected?
  end

  def health_connected? = health_source.present?

  # Removes everything that came from a health platform; manual entries are never touched.
  def disconnect_health!
    transaction do
      weigh_ins.where.not(source: "manual").delete_all
      workout_logs.where.not(source: "manual").delete_all
      daily_activities.delete_all
      update!(health_source: nil, health_connected_at: nil, health_last_synced_at: nil, share_activity_with_coach: false)
    end
  end

  # The signup free trial: premium for TrialClaim::DURATION, with the tighter TRIAL limits in PlanLimits. Any real
  # entitlement (purchase, sponsorship by a nutritionist) replaces it.
  def start_trial!
    update!(plan: "premium", plan_expires_at: TrialClaim::DURATION.from_now, trial_ends_at: TrialClaim::DURATION.from_now)
  end

  def trial? = trial_ends_at&.future? && !sponsored? && premium? || false

  # The one place a plan changes. Called by the (future) subscription webhook or by `rake plan:set`; never by user input.
  def apply_entitlement!(plan:, expires_at: nil)
    update!(plan: plan, plan_expires_at: plan == "premium" ? expires_at : nil, trial_ends_at: nil)
  end

  def coach_safety_mode?
    coach_safety_until.present? && coach_safety_until.future?
  end

  def enter_coach_safety_mode!
    update_column(:coach_safety_until, SAFETY_MODE_DURATION.from_now)
  end

  private

  def time_zone_must_exist
    errors.add(:time_zone, "is not a valid time zone") unless ActiveSupport::TimeZone[time_zone]
  end
end
