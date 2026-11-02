class CoachLink < ApplicationRecord
  belongs_to :nutritionist
  belongs_to :user

  validates :user_id, uniqueness: true
  validate :nutritionist_has_a_seat, on: :create

  private

  def nutritionist_has_a_seat
    return unless nutritionist
    errors.add(:base, "nutritionist_full") if nutritionist.coach_links.count >= nutritionist.client_limit
  end
end
