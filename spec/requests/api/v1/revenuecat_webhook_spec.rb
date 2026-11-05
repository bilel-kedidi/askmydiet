require "rails_helper"

RSpec.describe "POST /api/v1/webhooks/revenuecat", type: :request do
  let(:user) { create(:user) }
  let(:secret) { "whsec_test" }
  let(:headers) { { "Authorization" => secret } }
  let(:expiry_ms) { (30.days.from_now.to_f * 1000).to_i }

  before { stub_const("ENV", ENV.to_h.merge("REVENUECAT_WEBHOOK_AUTH" => secret)) }

  def event(type, at: Time.current, **fields)
    { event: { type: type, app_user_id: user.id, entitlement_ids: [ "premium" ], event_timestamp_ms: (at.to_f * 1000).to_i, expiration_at_ms: expiry_ms }.merge(fields) }
  end

  def send_event(type, **opts) = post("/api/v1/webhooks/revenuecat", params: event(type, **opts), headers: headers, as: :json)

  it "rejects a wrong or missing secret, and everything when no secret is configured" do
    post "/api/v1/webhooks/revenuecat", params: event("INITIAL_PURCHASE"), headers: { "Authorization" => "nope" }, as: :json
    expect(response).to have_http_status(:unauthorized)

    stub_const("ENV", ENV.to_h.merge("REVENUECAT_WEBHOOK_AUTH" => ""))
    post "/api/v1/webhooks/revenuecat", params: event("INITIAL_PURCHASE"), headers: { "Authorization" => "" }, as: :json
    expect(response).to have_http_status(:unauthorized)
    expect(user.reload.plan).to eq("free")
  end

  it "grants premium until the store's expiry on purchase" do
    send_event("INITIAL_PURCHASE")
    expect(response).to have_http_status(:ok)
    user.reload
    expect(user.premium?).to be(true)
    expect(user.plan_expires_at).to be_within(2.seconds).of(Time.zone.at(expiry_ms / 1000))
  end

  it "records the first purchase after a trial, once" do
    user.start_trial!
    send_event("INITIAL_PURCHASE", at: 2.minutes.ago)
    converted = user.reload.trial_converted_at
    expect(converted).to be_present

    send_event("RENEWAL", at: 1.minute.ago)
    expect(user.reload.trial_converted_at).to eq(converted)
  end

  it "does not mark a purchase without a trial as a conversion" do
    send_event("INITIAL_PURCHASE")
    expect(user.reload.trial_converted_at).to be_nil
  end

  it "extends on renewal and keeps access after a cancellation until expiry" do
    send_event("INITIAL_PURCHASE", at: 2.minutes.ago)
    later_ms = expiry_ms + 30.days.in_milliseconds
    send_event("RENEWAL", at: 1.minute.ago, expiration_at_ms: later_ms)
    expect(user.reload.plan_expires_at).to be_within(2.seconds).of(Time.zone.at(later_ms / 1000))

    send_event("CANCELLATION", at: Time.current)
    expect(user.reload.premium?).to be(true)
  end

  it "ends premium on expiration" do
    send_event("INITIAL_PURCHASE", at: 1.minute.ago)
    send_event("EXPIRATION", expiration_at_ms: 1.minute.ago.to_i * 1000)
    expect(user.reload.premium?).to be(false)
    expect(user.plan).to eq("free")
  end

  it "ignores stale or duplicate events (out-of-order delivery)" do
    send_event("EXPIRATION", at: Time.current)
    send_event("INITIAL_PURCHASE", at: 1.hour.ago)
    expect(user.reload.premium?).to be(false)
  end

  it "answers 200 and changes nothing for tests, anonymous users, unknown users and other entitlements" do
    send_event("TEST")
    send_event("INITIAL_PURCHASE", app_user_id: "$RCAnonymousID:abc", original_app_user_id: "$RCAnonymousID:abc")
    send_event("INITIAL_PURCHASE", app_user_id: SecureRandom.uuid, original_app_user_id: nil)
    send_event("INITIAL_PURCHASE", entitlement_ids: [ "something_else" ])
    expect(response).to have_http_status(:ok)
    expect(user.reload.plan).to eq("free")
  end

  it "finds the user through an alias" do
    send_event("INITIAL_PURCHASE", app_user_id: "$RCAnonymousID:abc", aliases: [ "$RCAnonymousID:abc", user.id ])
    expect(user.reload.premium?).to be(true)
  end
end
