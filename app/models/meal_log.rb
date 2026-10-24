class MealLog < ApplicationRecord
  MEAL_TYPES = %w[breakfast lunch dinner snack].freeze

  belongs_to :user
  belongs_to :plan_item, optional: true

  scope :between, ->(from, to) { where(eaten_on: from..to) }

  validates :meal_type, inclusion: { in: MEAL_TYPES }
  validates :name, presence: true
  validates :calories, numericality: { only_integer: true, greater_than_or_equal_to: 0, less_than_or_equal_to: 10_000 }
  validates :protein_g, :carbs_g, :fat_g, numericality: { greater_than_or_equal_to: 0 }, allow_nil: true
  validate :plan_item_belongs_to_user

  before_validation { self.logged_at ||= Time.current }
  before_validation { self.eaten_on ||= user&.today }

  private

  def plan_item_belongs_to_user
    errors.add(:plan_item, "is invalid") if plan_item && plan_item.user_id != user_id
  end
end
