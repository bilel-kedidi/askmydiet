class Message < ApplicationRecord
  ROLES = %w[user assistant].freeze
  KINDS = %w[chat checkin safety].freeze

  belongs_to :conversation
  has_many :plan_change_proposals, dependent: :nullify

  validates :role, inclusion: { in: ROLES }
  validates :kind, inclusion: { in: KINDS }
  validates :content, presence: true

  after_create { conversation.update_column(:last_message_at, created_at) }
end
