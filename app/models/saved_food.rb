# A food or meal the user saved with its own values ("My foods"), for the things the food database gets wrong or lacks.
class SavedFood < ApplicationRecord
  MAX_PER_USER = 200

  belongs_to :user

  validates :name, presence: true, length: { maximum: 120 }
  validates :serving, length: { maximum: 60 }, allow_nil: true
  validates :calories, numericality: { only_integer: true, greater_than_or_equal_to: 0, less_than_or_equal_to: 10_000 }
  validates :protein_g, :carbs_g, :fat_g, numericality: { greater_than_or_equal_to: 0 }, allow_nil: true
  validate :within_limit, on: :create

  before_validation { self.name = name.to_s.strip }

  private

  def within_limit
    errors.add(:base, "You can save up to #{MAX_PER_USER} foods") if user && user.saved_foods.count >= MAX_PER_USER
  end
end
