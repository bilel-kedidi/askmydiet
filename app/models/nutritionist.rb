# A professional who invites clients into the app by QR code and follows their data. Signs in on the web (/pro), never
# through the mobile API. The plan caps how many clients can be linked at once.
class Nutritionist < ApplicationRecord
  PLANS = { "starter" => 5, "pro" => 30, "studio" => 150 }.freeze
  INVITE_TTL = 7.days

  has_secure_password
  has_many :coach_invites, dependent: :destroy
  has_many :coach_links, dependent: :destroy
  has_many :coach_engagements, dependent: :restrict_with_error
  has_many :clients, through: :coach_links, source: :user

  normalizes :email, with: ->(email) { email.strip.downcase }

  validates :email, presence: true, uniqueness: true, format: { with: URI::MailTo::EMAIL_REGEXP }
  validates :name, presence: true
  validates :password, length: { minimum: 10 }, allow_nil: true
  validates :plan, inclusion: { in: PLANS.keys }
  validates :client_fee_cents, numericality: { only_integer: true, greater_than_or_equal_to: 0 }

  # A lapsed plan stops new invites and ends the premium access it sponsored; no expiry means open-ended.
  def active? = plan_expires_at.nil? || plan_expires_at.future?

  def client_limit = PLANS.fetch(plan)

  def pending_invites = coach_invites.pending

  # Seats left once clients and still-open invites are counted, so a QR that was shown can always be redeemed.
  def seats_left = [ client_limit - coach_links.count - pending_invites.count, 0 ].max

  def issue_invite!(label: nil)
    coach_invites.create!(label: label.presence, expires_at: INVITE_TTL.from_now)
  end
end
