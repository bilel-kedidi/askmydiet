class PlanItem < ApplicationRecord
  KINDS = %w[meal workout].freeze

  belongs_to :user
  has_many :meal_logs, dependent: :nullify
  has_many :workout_logs, dependent: :nullify

  scope :active, -> { where(active: true) }
  # wday: 0 = Sunday .. 6 = Saturday (Date#wday)
  scope :on_weekday, ->(wday) { where("? = ANY (days_of_week)", wday) }

  validates :kind, inclusion: { in: KINDS }
  validates :title, presence: true
  validates :target_calories, :target_duration_min, numericality: { only_integer: true, greater_than: 0 }, allow_nil: true
  validate :days_of_week_valid

  private

  def days_of_week_valid
    return if days_of_week.present? && days_of_week.all? { |d| (0..6).cover?(d) }

    errors.add(:days_of_week, "must contain values between 0 (Sunday) and 6 (Saturday)")
  end
end
