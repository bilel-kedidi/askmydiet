class WorkoutLog < ApplicationRecord
  STATUSES = %w[done skipped].freeze
  SOURCES = %w[manual apple_health health_connect].freeze

  belongs_to :user
  belongs_to :plan_item, optional: true

  scope :between, ->(from, to) { where(performed_on: from..to) }
  scope :done, -> { where(status: "done") }

  validates :workout_type, presence: true
  validates :source, inclusion: { in: SOURCES }
  validates :status, inclusion: { in: STATUSES }
  validates :duration_min, numericality: { only_integer: true, greater_than: 0, less_than_or_equal_to: 720 }, allow_nil: true
  validates :calories_burned, numericality: { only_integer: true, greater_than_or_equal_to: 0 }, allow_nil: true
  validate :plan_item_belongs_to_user

  before_validation { self.performed_on ||= user&.today }

  private

  def plan_item_belongs_to_user
    errors.add(:plan_item, "is invalid") if plan_item && plan_item.user_id != user_id
  end
end
