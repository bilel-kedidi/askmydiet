class CoachLink < ApplicationRecord
  belongs_to :nutritionist
  belongs_to :user

  # Why the link ended, for the engagement history; set by the caller before destroy (defaults below).
  attr_writer :ended_by

  validates :user_id, uniqueness: true
  validate :nutritionist_has_a_seat, on: :create

  after_create { nutritionist.coach_engagements.create!(user: user, user_email: user.email, user_name: user.name, started_at: Time.current) }
  after_destroy :close_engagement

  # Sponsored Premium runs until `expires_at`; the nutritionist renews it. The link itself (and the data sharing) is not
  # tied to it: the client can still stop sharing at any time.
  def active? = expires_at.nil? || expires_at.future?

  private

  def close_engagement
    ended_by = @ended_by || (destroyed_by_association ? "account_deleted" : "user")
    CoachEngagement.ongoing.where(nutritionist_id: nutritionist_id, user_id: user_id).update_all(ended_at: Time.current, ended_by: ended_by, updated_at: Time.current)
  end

  def nutritionist_has_a_seat
    return unless nutritionist
    errors.add(:base, "nutritionist_full") if nutritionist.coach_links.count >= nutritionist.client_limit
  end
end
