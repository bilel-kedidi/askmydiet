require "rails_helper"

RSpec.describe Coach::ContextBuilder do
  let(:user) { create(:user, time_zone: "Europe/Paris") }
  let(:context) { described_class.new(user).call }

  it "tells the coach the plan limits so it can explain a blocked feature" do
    expect(context).to include("App limits: plan Free", "Coach messages today 0 of 3", "AI meal estimates today 0 of 1")
    expect(context).to include("18:6, 20:4, OMAD and custom lengths are Premium only", "need Apple Health or Health Connect connected")
  end

  it "leaves out what does not apply" do
    user.apply_entitlement!(plan: "premium")
    user.update!(health_source: "health_connect", health_connected_at: Time.current)
    expect(context).to include("App limits: plan Premium")
    expect(context).not_to include("Premium only", "need Apple Health")
  end

  it "explains wellbeing mode: why, what is paused, when it ends and who to ask, without numbers" do
    user.update_column(:coach_safety_until, Time.zone.parse("2026-12-12 12:00"))
    built = described_class.new(user, now: Time.zone.parse("2026-11-28 12:00")).call
    expect(built).to include("Wellbeing mode facts", "turned on Saturday 28 November 2026", "ends on its own on Saturday 12 December 2026", "fasts stop at 16 hours", "can't be made stricter", "support@askmydiet.com")
    expect(built).to include("Wellbeing mode is active", "App limits") # the coach keeps its full context
  end
end
