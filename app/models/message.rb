class Message < ApplicationRecord
  ROLES = %w[user assistant].freeze
  KINDS = %w[chat checkin safety].freeze
  STATUSES = %w[complete streaming failed].freeze
  # A streaming reply that hasn't been touched for this long is treated as failed (the worker died or timed out).
  STALE_AFTER = 90.seconds

  belongs_to :conversation
  has_many :plan_change_proposals, dependent: :nullify
  has_many :recipes, dependent: :nullify

  validates :role, inclusion: { in: ROLES }
  validates :kind, inclusion: { in: KINDS }
  validates :status, inclusion: { in: STATUSES }
  validates :content, presence: true, unless: -> { status != "complete" } # placeholders start empty

  scope :complete, -> { where(status: "complete") }
  scope :streaming_now, -> { where(status: "streaming").where(updated_at: STALE_AFTER.ago..) }

  def streaming? = status == "streaming"

  # What clients should believe: a long-silent "streaming" reply is reported as failed so no one polls forever.
  def effective_status
    return "failed" if streaming? && updated_at < STALE_AFTER.ago

    status
  end

  after_create { conversation.update_column(:last_message_at, created_at) }
end
