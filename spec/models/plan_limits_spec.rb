require "rails_helper"

RSpec.describe PlanLimits do
  include ActiveSupport::Testing::TimeHelpers

  it "gives free plans small limits and premium plans larger ones" do
    free = described_class.for_plan("free")
    premium = described_class.for_plan("premium")

    expect(free).to have_attributes(coach_messages_per_day: 3, estimates_per_day: 1, ai_checkins: false, ads: true)
    expect(premium).to have_attributes(coach_messages_per_day: 50, estimates_per_day: 30, ai_checkins: true, ads: false)
    expect(free.daily_cost_micros).to be < premium.daily_cost_micros
  end

  it "gives free plans a cheaper model, each configurable by env var" do
    expect(described_class.for_plan("free")).to have_attributes(coach_model: "claude-haiku-5-5", estimate_model: "claude-haiku-5-5")
    expect(described_class.for_plan("premium")).to have_attributes(coach_model: "claude-sonnet-5-5", estimate_model: "claude-sonnet-5-5")

    allow(ENV).to receive(:fetch).and_call_original
    allow(ENV).to receive(:fetch).with("FREE_COACH_MODEL", anything).and_return("claude-sonnet-5-5")
    allow(ENV).to receive(:fetch).with("COACH_MODEL", anything).and_return("claude-fable-5-1")
    expect(described_class.for_plan("free").coach_model).to eq("claude-sonnet-5-5")
    expect(described_class.for_plan("premium").coach_model).to eq("claude-fable-5-1")
  end

  it "gives trial users premium features with small caps and a cheap photo model" do
    user = create(:user).tap(&:start_trial!)

    expect(described_class.for(user)).to have_attributes(trial: true, ads: false, coach_messages_per_day: 10, estimates_per_day: 5,
                                                         daily_cost_micros: 300_000, estimate_model: "claude-haiku-5-5", coach_model: "claude-sonnet-5-5")
  end

  it "ends the trial limits when the trial lapses or a real plan is applied" do
    user = create(:user).tap(&:start_trial!)
    expect(described_class.for(user).trial).to be(true)

    user.apply_entitlement!(plan: "premium", expires_at: 1.month.from_now)
    expect(described_class.for(user).trial).to be_falsey
    expect(described_class.for(user).coach_messages_per_day).to eq(50)

    lapsed = create(:user).tap(&:start_trial!)
    travel_to(4.days.from_now) { expect(described_class.for(lapsed).plan).to eq("free") }
  end

  it "treats unknown plans as free" do
    expect(described_class.for_plan("platinum").plan).to eq("free")
  end

  it "uses the user's effective plan" do
    user = create(:user)
    expect(described_class.for(user).plan).to eq("free")
    user.apply_entitlement!(plan: "premium")
    expect(described_class.for(user).plan).to eq("premium")
  end
end

RSpec.describe User, "plans" do
  let(:user) { create(:user) }

  it "starts on the free plan" do
    expect(user).to have_attributes(plan: "free", effective_plan: "free", premium?: false)
  end

  it "is premium until the expiry passes, then lapses to free on its own" do
    user.apply_entitlement!(plan: "premium", expires_at: 1.day.from_now)
    expect(user.premium?).to be(true)

    user.update_column(:plan_expires_at, 1.minute.ago)
    expect(user.reload.effective_plan).to eq("free")
    expect(user.plan).to eq("premium") # the stored value is untouched; only the effective plan changes
  end

  it "is open-ended without an expiry, and moving to free clears the expiry" do
    user.apply_entitlement!(plan: "premium")
    expect(user.premium?).to be(true)
    user.apply_entitlement!(plan: "free", expires_at: 1.day.from_now)
    expect(user).to have_attributes(plan: "free", plan_expires_at: nil)
  end

  it "rejects unknown plans" do
    expect { user.apply_entitlement!(plan: "platinum") }.to raise_error(ActiveRecord::RecordInvalid)
  end
end
