# A food or meal the user saved with its own values ("My foods"), for the things the food database gets wrong or lacks.
# The values are for one portion. The coach uses these as its memory, so "I had a Yopro" needs no numbers again.
# A batch (home brownies) also has a number of portions, and any food can have a last day.
class SavedFood < ApplicationRecord
  MAX_PER_USER = 200
  MAX_PORTIONS = 1_000

  belongs_to :user
  has_many :meal_logs, dependent: :nullify

  validates :name, presence: true, length: { maximum: 120 }
  validates :serving, length: { maximum: 60 }, allow_nil: true
  validates :calories, numericality: { only_integer: true, greater_than_or_equal_to: 0, less_than_or_equal_to: 10_000 }
  validates :protein_g, :carbs_g, :fat_g, numericality: { greater_than_or_equal_to: 0 }, allow_nil: true
  validates :portions_total, numericality: { greater_than_or_equal_to: 0, less_than_or_equal_to: 10 * MAX_PORTIONS }, allow_nil: true
  validate :within_limit, on: :create
  validate :portions_left_acceptable

  before_validation { self.name = name.to_s.strip }

  # Adds the portions eaten to each row in the same query (see #portions_eaten).
  scope :with_portions_eaten, lambda {
    select("saved_foods.*", "(SELECT COALESCE(SUM(meal_logs.portions), 0) FROM meal_logs WHERE meal_logs.saved_food_id = saved_foods.id) AS portions_eaten_sum")
  }
  # Still worth offering: not a finished batch and not past its last day.
  def active?(today = user.today) = !finished? && !expired?(today)

  def self.find_by_name(name) = find_by("lower(name) = ?", name.to_s.strip.downcase)
  before_save :apply_portions_left

  # Counted from the meal logs, so deleting or correcting a logged meal gives its portions back.
  def portions_eaten
    has_attribute?(:portions_eaten_sum) ? BigDecimal(self[:portions_eaten_sum].to_s) : meal_logs.sum(:portions)
  end

  # nil when the food is not a batch (it never runs out).
  def portions_left
    return @portions_left if @portions_left_changed

    portions_total && [ portions_total - portions_eaten, 0 ].max
  end

  # Sets how many portions are left from now on: a new batch, or a correction ("my kids ate two").
  def portions_left=(value)
    @portions_left_changed = true
    @portions_left = value.presence
  end

  def finished? = portions_left&.zero? || false

  def expired?(today = user.today) = expires_on.present? && expires_on < today

  def reload(*)
    @portions_left_changed = false
    super
  end

  private

  # The total is "already eaten + what is left", so meals from an earlier batch do not count against a new one.
  def apply_portions_left
    return unless @portions_left_changed

    self.portions_total = @portions_left && (BigDecimal(@portions_left.to_s) + (new_record? ? 0 : meal_logs.sum(:portions)))
    @portions_left_changed = false
  end

  def portions_left_acceptable
    return unless @portions_left_changed && @portions_left

    number = BigDecimal(@portions_left.to_s, exception: false)
    errors.add(:portions_left, "must be between 0 and #{MAX_PORTIONS}") unless number && number >= 0 && number <= MAX_PORTIONS
  end

  def within_limit
    errors.add(:base, "You can save up to #{MAX_PER_USER} foods") if user && user.saved_foods.count >= MAX_PER_USER
  end
end
