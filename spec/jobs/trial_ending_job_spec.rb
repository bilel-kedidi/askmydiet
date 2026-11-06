require "rails_helper"

RSpec.describe TrialEndingJob do
  include ActiveSupport::Testing::TimeHelpers

  let(:now) { Time.utc(2026, 11, 5, 12, 0) }
  let(:notifier) { instance_double(PushNotifier, notify: 1) }
  let(:user) { create(:user, time_zone: "UTC", locale: "fr") }

  before do
    travel_to now # User#trial? reads the real clock
    create(:device, user: user)
    user.update!(plan: "premium", plan_expires_at: now + 10.hours, trial_ends_at: now + 10.hours)
  end

  it "warns once, in the user's language, when the trial ends within a day" do
    described_class.perform_now(now, notifier: notifier)
    described_class.perform_now(now + 1.hour, notifier: notifier)

    expect(notifier).to have_received(:notify).once.with(user, title: "Ton essai gratuit se termine bientôt", body: a_string_including("Garde ton coach"), data: { type: "trial_ending" })
  end

  it "waits for the daytime and skips trials that end later or that were already replaced by a purchase" do
    described_class.perform_now(Time.utc(2026, 11, 5, 3, 0), notifier: notifier) # night
    expect(notifier).not_to have_received(:notify)

    user.update!(trial_ends_at: now + 3.days)
    described_class.perform_now(now, notifier: notifier)
    expect(notifier).not_to have_received(:notify)

    user.update!(trial_ends_at: now + 5.hours)
    user.apply_entitlement!(plan: "premium", expires_at: 1.month.from_now) # bought: trial_ends_at cleared
    described_class.perform_now(now, notifier: notifier)
    expect(notifier).not_to have_received(:notify)
  end
end
