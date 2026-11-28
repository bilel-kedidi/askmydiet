require "rails_helper"

RSpec.describe Coach::Checkins do
  let(:user) { create(:user, time_zone: "Europe/Paris") }
  let(:notifier) { instance_double(PushNotifier, notify: 1) }
  let(:llm) { FakeLlm.new([ FakeLlm.text("Quick check-in: want an easy win today?") ]) }
  # Mon 2026-10-26 09:05 Paris (UTC+1 after DST ends on Oct 25) => 08:05 UTC
  let(:monday_9am) { Time.utc(2026, 10, 26, 8, 5) }
  let(:sunday_6pm) { Time.utc(2026, 10, 25, 17, 5) }

  before do
    user.apply_entitlement!(plan: "premium")
    create(:device, user: user)
  end

  def run(now) = described_class.new(llm: llm, notifier: notifier, now: now).run

  context "after a missed day" do
    before { create(:meal_log, user: user, eaten_on: Date.new(2026, 10, 22)) }

    it "sends one check-in as a chat message and a push" do
      run(monday_9am)

      message = user.conversations.first.messages.last
      expect(message).to have_attributes(role: "assistant", kind: "checkin", content: "Quick check-in: want an easy win today?")
      expect(notifier).to have_received(:notify).with(user, hash_including(title: "Coach", body: message.content))
      expect(CoachUsage.last.purpose).to eq("checkin")
    end

    it "is idempotent within the same day" do
      2.times { run(monday_9am) }
      expect(user.coach_checkins.count).to eq(1)
    end

    it "does not send outside the 9am hour" do
      run(monday_9am + 3.hours)
      expect(notifier).not_to have_received(:notify)
    end

    it "respects the cooldown between missed-day check-ins" do
      user.coach_checkins.create!(kind: "missed_day", local_date: Date.new(2026, 10, 24))
      run(monday_9am)
      expect(notifier).not_to have_received(:notify)
    end
  end

  it "does not nag when yesterday had a log" do
    create(:meal_log, user: user, eaten_on: Date.new(2026, 10, 25), calories: 1600)
    run(monday_9am)
    expect(notifier).not_to have_received(:notify)
  end

  it "does not nag users who have been inactive for weeks" do
    run(monday_9am)
    expect(notifier).not_to have_received(:notify)
  end

  it "sends an evening recap to people who logged today, and only then" do
    evening = Time.utc(2026, 10, 26, 20, 5) # 21:05 Paris
    run(evening)
    expect(notifier).not_to have_received(:notify)

    create(:meal_log, user: user, eaten_on: Date.new(2026, 10, 26))
    run(evening)
    run(evening)
    expect(user.coach_checkins.pluck(:kind)).to eq([ "daily" ])
    expect(notifier).to have_received(:notify).once
  end

  it "sends the weekly recap on Sunday evening" do
    run(sunday_6pm)
    expect(user.coach_checkins.pluck(:kind)).to eq([ "weekly" ])
    expect(llm.calls.first[:system].last[:text]).to include("end of the week")
  end

  it "skips users who opted out, are in wellbeing mode, or have no devices" do
    user.update!(coach_checkins_enabled: false)
    run(sunday_6pm)
    user.update!(coach_checkins_enabled: true)
    user.enter_coach_safety_mode!
    run(sunday_6pm)
    user.update_column(:coach_safety_until, nil)
    user.devices.destroy_all
    run(sunday_6pm)
    expect(notifier).not_to have_received(:notify)
  end

  it "falls back to a template when the model fails" do
    broken = instance_double(Coach::LlmClient)
    allow(broken).to receive(:complete).and_raise("boom")
    described_class.new(llm: broken, notifier: notifier, now: sunday_6pm).run
    expect(user.conversations.first.messages.last.content).to match(/Another week done/)
  end
end
