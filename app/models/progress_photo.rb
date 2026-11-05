# A body-progress photo. Private: only streamed back to its owner, never exposed through a public or signed URL.
class ProgressPhoto < ApplicationRecord
  MAX_PER_USER = 200

  belongs_to :user
  has_one_attached :photo, dependent: :purge_later

  validates :note, length: { maximum: 200 }, allow_nil: true
  validate :photo_acceptable
  validate :within_limit, on: :create

  before_validation { self.taken_on ||= user&.today }

  private

  def photo_acceptable
    return errors.add(:photo, "can't be blank") unless photo.attached?

    errors.add(:photo, "must be a JPEG, PNG or WebP image") unless MealLog::PHOTO_TYPES.include?(photo.blob.content_type)
    errors.add(:photo, "is too large (max 5 MB)") if photo.blob.byte_size > MealLog::MAX_PHOTO_BYTES
  end

  def within_limit
    errors.add(:base, "You can keep up to #{MAX_PER_USER} progress photos") if user && user.progress_photos.count >= MAX_PER_USER
  end
end
