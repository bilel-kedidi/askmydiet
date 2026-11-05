# A period during which a user was linked to a nutritionist. Opened and closed by CoachLink, never deleted with it, so
# admin can still see that the relationship happened (and bill for it) after the nutritionist removed the client.
class CoachEngagement < ApplicationRecord
  ENDED_BY = %w[nutritionist user switched account_deleted].freeze

  belongs_to :nutritionist
  belongs_to :user, optional: true

  scope :ongoing, -> { where(ended_at: nil) }
  # Overlaps the month: started before it ended and was not over before it began.
  scope :during, ->(month) { where(started_at: ...month.end_of_month.end_of_day).where("ended_at IS NULL OR ended_at >= ?", month.beginning_of_month.beginning_of_day) }

  validates :ended_by, inclusion: { in: ENDED_BY }, allow_nil: true

  def open? = ended_at.nil?
end
