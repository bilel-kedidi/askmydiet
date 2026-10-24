class Conversation < ApplicationRecord
  belongs_to :user
  has_many :messages, dependent: :destroy
  has_many :coach_usages, dependent: :nullify

  # The app exposes one ongoing chat per user; older rows would be kept if we ever add threads.
  def self.current_for(user)
    user.conversations.order(:created_at).last || user.conversations.create!
  end
end
