# A recipe the coach wrote in the chat. Saved as soon as it is shown, so it stays available after the chat is cleared.
class Recipe < ApplicationRecord
  MAX_ITEMS = 40

  belongs_to :user
  belongs_to :message, optional: true
  # The user's own photo of the dish. Private: only streamed back to its owner, never exposed through a public or signed URL.
  has_one_attached :photo, dependent: :purge_later do |attachable|
    # The small square shown in lists: made once, kept with the photo in storage and deleted with it.
    attachable.variant :thumb, resize_to_fill: [ 240, 240 ], format: :jpg, saver: { quality: 75, strip: true }
  end

  validates :title, presence: true, length: { maximum: 120 }
  validates :servings, numericality: { only_integer: true, in: 1..50 }
  validates :calories_per_serving, numericality: { only_integer: true, in: 0..3000 }, allow_nil: true
  validates :protein_g_per_serving, numericality: { only_integer: true, in: 0..300 }, allow_nil: true
  validate :lists_valid
  validate :photo_acceptable

  # Models sometimes send a single string or non-strings; keep clean, non-empty text lines.
  def ingredients=(value)
    super(self.class.lines(value))
  end

  def steps=(value)
    super(self.class.lines(value))
  end

  # One emoji for the card; anything else the model sends (letters, several symbols) is dropped.
  def emoji=(value)
    first = value.to_s.strip.scan(/\X/).first
    super(first.present? && !first.match?(/[[:alnum:]]/) ? first : nil)
  end

  def self.lines(value) = Array(value).map { |line| line.to_s.strip.first(300) }.reject(&:blank?)

  private

  def photo_acceptable
    return unless photo.attached?

    errors.add(:photo, "must be a JPEG, PNG or WebP image") unless MealLog::PHOTO_TYPES.include?(photo.blob.content_type)
    errors.add(:photo, "is too large (max 5 MB)") if photo.blob.byte_size > MealLog::MAX_PHOTO_BYTES
  end

  def lists_valid
    errors.add(:ingredients, "can't be empty") if ingredients.empty?
    errors.add(:steps, "can't be empty") if steps.empty?
    errors.add(:base, "Too many ingredients or steps") if ingredients.size > MAX_ITEMS || steps.size > MAX_ITEMS
  end
end
