class MealLog < ApplicationRecord
  MEAL_TYPES = %w[breakfast lunch dinner snack].freeze
  CALORIE_SOURCES = %w[manual estimated].freeze
  PHOTO_TYPES = %w[image/jpeg image/png image/webp].freeze
  MAX_PHOTO_BYTES = 5.megabytes

  belongs_to :user
  belongs_to :plan_item, optional: true
  # The remembered food this meal came from, and how many portions of it were eaten.
  belongs_to :saved_food, optional: true, touch: true
  has_one_attached :photo, dependent: :purge_later

  scope :between, ->(from, to) { where(eaten_on: from..to) }

  validates :meal_type, inclusion: { in: MEAL_TYPES }
  validates :name, presence: true
  validates :calories, numericality: { only_integer: true, greater_than_or_equal_to: 0, less_than_or_equal_to: 10_000 }
  validates :protein_g, :carbs_g, :fat_g, numericality: { greater_than_or_equal_to: 0 }, allow_nil: true
  validates :calorie_source, inclusion: { in: CALORIE_SOURCES }
  validate :plan_item_belongs_to_user
  validates :portions, numericality: { greater_than: 0, less_than_or_equal_to: 100 }, allow_nil: true
  validate :saved_food_belongs_to_user
  validate :photo_acceptable

  before_validation { self.logged_at ||= Time.current }
  before_validation { self.eaten_on ||= user&.today }
  before_validation { self.portions ||= 1 if saved_food_id }

  private

  def photo_acceptable
    return unless photo.attached?

    errors.add(:photo, "must be a JPEG, PNG or WebP image") unless PHOTO_TYPES.include?(photo.blob.content_type)
    errors.add(:photo, "is too large (max 5 MB)") if photo.blob.byte_size > MAX_PHOTO_BYTES
  end

  def saved_food_belongs_to_user
    errors.add(:saved_food, "is invalid") if saved_food_id && saved_food&.user_id != user_id
  end

  def plan_item_belongs_to_user
    errors.add(:plan_item, "is invalid") if plan_item && plan_item.user_id != user_id
  end
end
