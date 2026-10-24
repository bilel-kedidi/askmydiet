# A coach-suggested change to the user's plan. Nothing is applied until the user accepts it.
class PlanChangeProposal < ApplicationRecord
  STATUSES = %w[pending accepted rejected].freeze
  ACTIONS = %w[add update remove set_calorie_target].freeze
  PLAN_FIELDS = %w[kind title category time_of_day days_of_week target_calories target_duration_min active].freeze

  belongs_to :user
  belongs_to :message, optional: true

  validates :summary, presence: true
  validates :status, inclusion: { in: STATUSES }
  validate :payload_valid, on: :create

  scope :pending, -> { where(status: "pending") }

  def pending? = status == "pending"

  def accept!
    raise ActiveRecord::RecordInvalid.new(self) unless pending?

    transaction do
      payload.each { |change| apply(change) }
      update!(status: "accepted", decided_at: Time.current)
    end
  end

  def reject!
    raise ActiveRecord::RecordInvalid.new(self) unless pending?

    update!(status: "rejected", decided_at: Time.current)
  end

  # Returns error strings for a list of proposed changes (without saving anything).
  def self.validate_changes(user, changes)
    return [ "changes must be a non-empty list" ] unless changes.is_a?(Array) && changes.any?

    changes.each_with_index.flat_map do |change, i|
      change = change.to_h.with_indifferent_access
      action = change[:action]
      next [ "change #{i + 1}: unknown action #{action.inspect}" ] unless ACTIONS.include?(action)

      case action
      when "set_calorie_target"
        profile = user.profile
        profile.daily_calorie_target = change[:calories]
        problems = profile.valid? ? [] : profile.errors.full_messages_for(:daily_calorie_target)
        profile.restore_attributes # validation only: never leave the unsaved value on the loaded record
        problems.map { |m| "change #{i + 1}: #{m}" }
      when "add"
        item = user.plan_items.build(fields_for(change))
        item.valid? ? [] : item.errors.full_messages.map { |m| "change #{i + 1}: #{m}" }
      else
        item = user.plan_items.find_by(id: change[:plan_item_id])
        next [ "change #{i + 1}: plan_item_id not found" ] unless item
        next [] if action == "remove"

        item.assign_attributes(fields_for(change))
        item.valid? ? [] : item.errors.full_messages.map { |m| "change #{i + 1}: #{m}" }
      end
    end
  end

  def self.fields_for(change)
    change = change.to_h.with_indifferent_access
    (change[:fields] || {}).to_h.slice(*PLAN_FIELDS)
  end

  private

  def payload_valid
    problems = self.class.validate_changes(user, payload)
    errors.add(:payload, problems.join("; ")) if problems.any?
  end

  def apply(change)
    change = change.with_indifferent_access
    case change[:action]
    when "add" then user.plan_items.create!(self.class.fields_for(change))
    when "update" then user.plan_items.find(change[:plan_item_id]).update!(self.class.fields_for(change))
    when "remove" then user.plan_items.find(change[:plan_item_id]).destroy!
    when "set_calorie_target" then user.profile.update!(daily_calorie_target: change[:calories])
    end
  end
end
