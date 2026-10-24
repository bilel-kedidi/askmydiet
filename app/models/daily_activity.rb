class DailyActivity < ApplicationRecord
  belongs_to :user

  scope :between, ->(from, to) { where(date: from..to) }

  validates :date, presence: true, uniqueness: { scope: :user_id }
  validates :steps, numericality: { only_integer: true, greater_than_or_equal_to: 0, less_than_or_equal_to: 200_000 }
  validates :active_kcal, numericality: { only_integer: true, greater_than_or_equal_to: 0, less_than_or_equal_to: 20_000 }, allow_nil: true
  validates :source, inclusion: { in: User::HEALTH_SOURCES }
end
