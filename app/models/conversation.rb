class Conversation < ApplicationRecord
  belongs_to :user
  has_many :messages, dependent: :destroy
  has_many :coach_usages, dependent: :nullify

  TITLE_LENGTH = 60

  scope :with_messages, -> { where.associated(:messages).distinct }

  # The chat the app opens by default: the newest one. Older chats stay reachable from the history list.
  def self.current_for(user)
    user.conversations.order(:created_at).last || user.conversations.create!
  end

  # A specific chat of this user (RecordNotFound otherwise), or the current one when no id is given.
  def self.for(user, id)
    id.present? ? user.conversations.find(id) : current_for(user)
  end

  # "New chat": reuses the newest chat while it is still empty, so tapping twice doesn't pile up blank rows.
  def self.start_new_for(user)
    latest = user.conversations.order(:created_at).last
    latest && !latest.messages.exists? ? latest : user.conversations.create!
  end

  # Named after what the user said first, so the history list is readable without a model call.
  def name_from!(text)
    update_column(:title, text.to_s.squish.truncate(TITLE_LENGTH)) if title.blank?
  end
end
