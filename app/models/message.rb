class Message < ApplicationRecord
  ROLES = %w[user assistant].freeze
  KINDS = %w[chat checkin safety].freeze
  STATUSES = %w[complete streaming failed].freeze
  # A streaming reply that hasn't been touched for this long is treated as failed (the worker died or timed out).
  STALE_AFTER = 90.seconds

  belongs_to :conversation
  has_many :plan_change_proposals, dependent: :nullify
  has_many :recipes, dependent: :nullify

  # A picture the user sent to the coach (a meal, a label, a plan...). Private: only streamed back to its owner.
  has_one_attached :photo, dependent: :purge_later

  validates :role, inclusion: { in: ROLES }
  validates :kind, inclusion: { in: KINDS }
  validates :status, inclusion: { in: STATUSES }
  validates :content, presence: true, unless: -> { status != "complete" } # placeholders start empty
  validate :photo_acceptable, if: -> { photo.attached? }

  # Everything MessageResource reads, loaded up front so a page of messages costs a fixed number of queries.
  scope :for_display, -> { with_attached_photo.includes(:plan_change_proposals, recipes: { photo_attachment: :blob }) }
  scope :complete, -> { where(status: "complete") }
  scope :streaming_now, -> { where(status: "streaming").where(updated_at: STALE_AFTER.ago..) }

  def streaming? = status == "streaming"

  # What clients should believe: a long-silent "streaming" reply is reported as failed so no one polls forever.
  def effective_status
    return "failed" if streaming? && updated_at < STALE_AFTER.ago

    status
  end

  def photo? = photo.attached?

  after_create { conversation.update_column(:last_message_at, created_at) }

  private

  def photo_acceptable
    errors.add(:photo, "is only for your own messages") unless role == "user"
    errors.add(:photo, "must be a JPEG, PNG or WebP image") unless MealLog::PHOTO_TYPES.include?(photo.blob.content_type)
    errors.add(:photo, "is too large (max 5 MB)") if photo.blob.byte_size > MealLog::MAX_PHOTO_BYTES
  end
end
