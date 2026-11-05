# Applies one RevenueCat webhook event to a user's plan. The store is the source of truth for subscriptions; the app
# never says who is premium. Safe to receive twice or out of order: an event older than the last applied one is ignored.
#
# https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields
class RevenueCatEvent
  ENTITLEMENT = ENV.fetch("REVENUECAT_ENTITLEMENT", "premium")
  GRANTING = %w[INITIAL_PURCHASE RENEWAL PRODUCT_CHANGE UNCANCELLATION NON_RENEWING_PURCHASE TEMPORARY_ENTITLEMENT_GRANT].freeze
  # Cancelled / in billing retry: access continues until the period the store already paid for ends.
  KEEPING = %w[CANCELLATION BILLING_ISSUE SUBSCRIPTION_PAUSED].freeze
  REVOKING = %w[EXPIRATION].freeze

  Result = Struct.new(:status, :detail, keyword_init: true)

  def initialize(payload)
    @event = payload.to_h.with_indifferent_access[:event] || {}
  end

  def call
    type = @event[:type].to_s
    return Result.new(status: :ignored, detail: "no event") if type.blank?
    return Result.new(status: :ignored, detail: "test event") if type == "TEST"
    return Result.new(status: :ignored, detail: "other entitlement") unless this_entitlement?

    user = find_user
    return Result.new(status: :ignored, detail: "unknown user") unless user

    at = Time.zone.at(@event[:event_timestamp_ms].to_i / 1000.0)
    return Result.new(status: :ignored, detail: "stale event") if user.plan_event_at && at <= user.plan_event_at

    expires_at = @event[:expiration_at_ms].present? ? Time.zone.at(@event[:expiration_at_ms].to_i / 1000.0) : nil

    if GRANTING.include?(type)
      user.trial_converted_at ||= at if user.trial_ends_at.present? # first purchase after a trial, for the admin cohort report
      user.apply_entitlement!(plan: "premium", expires_at: expires_at)
    elsif KEEPING.include?(type)
      user.apply_entitlement!(plan: "premium", expires_at: expires_at) if expires_at && user.plan == "premium"
    elsif REVOKING.include?(type)
      user.apply_entitlement!(plan: "free")
    else
      return Result.new(status: :ignored, detail: "unhandled #{type}")
    end
    user.update_column(:plan_event_at, at)
    Result.new(status: :applied, detail: type)
  end

  private

  def this_entitlement?
    ids = Array(@event[:entitlement_ids].presence || @event[:entitlement_id].presence)
    ids.empty? || ids.include?(ENTITLEMENT)
  end

  # The app identifies the user to RevenueCat with their id; anonymous ids ("$RCAnonymousID:...") mean "never logged in".
  def find_user
    ids = [ @event[:app_user_id], @event[:original_app_user_id], *Array(@event[:aliases]) ].compact.map(&:to_s)
    ids.each do |id|
      next unless id.match?(/\A\h{8}-\h{4}-\h{4}-\h{4}-\h{12}\z/)

      user = User.find_by(id: id)
      return user if user
    end
    nil
  end
end
