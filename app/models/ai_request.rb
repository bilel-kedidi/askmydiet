# A slow AI call (meal estimate, recipe batch) made by a job instead of inside the web request: the app gets this row's id
# at once and asks for it until it is done. Short-lived: emptied when answered and purged after a day.
class AiRequest < ApplicationRecord
  # How many of each kind one user may have waiting. The daily limits count finished calls, so this is what stops a user
  # from queuing many at once. A second estimate is allowed: someone may give up on a photo and take another.
  MAX_PENDING = { "meal_estimate" => 2, "recipe_batch" => 1 }.freeze
  STATUSES = %w[pending done failed].freeze
  # Longer than the call's own time limits plus a normal wait in the queue: after this nobody is working on it.
  STALE_AFTER = 5.minutes
  KEEP_FOR = 1.day

  class TooMany < StandardError; end

  belongs_to :user

  validates :kind, inclusion: { in: MAX_PENDING.keys }
  validates :status, inclusion: { in: STATUSES }

  scope :waiting, -> { where(status: "pending", created_at: STALE_AFTER.ago..) }

  # Raises TooMany when the user already has as many waiting as allowed.
  def self.start!(user, kind, input)
    user.with_lock do
      raise TooMany if user.ai_requests.waiting.where(kind: kind).count >= MAX_PENDING.fetch(kind)

      user.ai_requests.create!(kind: kind, input: input)
    end
  end

  def pending? = status == "pending"
  def stale? = pending? && created_at < STALE_AFTER.ago

  def succeed!(result) = finish!(status: "done", result: result)

  def fail!(code, message, http_status, details: nil)
    finish!(status: "failed", error: { code: code, message: message, status: http_status, details: details }.compact)
  end

  private

  def finish!(attributes) = update!(input: {}, **attributes)
end
