require "rails_helper"

RSpec.describe SendDueRemindersJob do
  let(:user) { create(:user, time_zone: "Europe/Paris") }
  let(:now) { Time.utc(2026, 10, 19, 10, 35) } # Mon 12:35 Paris
  let(:notifier) { instance_double(PushNotifier, notify: 1) }

  it "notifies for due reminders exactly once" do
    reminder = create(:reminder, user: user, local_time: "12:30", kind: "workout")

    described_class.perform_now(now, notifier: notifier)
    described_class.perform_now(now + 1.minute, notifier: notifier)

    expect(notifier).to have_received(:notify).once.with(user, title: "Workout time", data: { type: "reminder", kind: "workout" })
    expect(reminder.reload.last_sent_on).to eq(Date.new(2026, 10, 19))
  end

  it "uses a custom title when set" do
    create(:reminder, user: user, local_time: "12:30", title: "Eat your lunch!")
    described_class.perform_now(now, notifier: notifier)
    expect(notifier).to have_received(:notify).with(user, hash_including(title: "Eat your lunch!"))
  end

  it "skips disabled and not-yet-due reminders" do
    create(:reminder, user: user, local_time: "12:30", enabled: false)
    create(:reminder, user: user, local_time: "18:00")
    described_class.perform_now(now, notifier: notifier)
    expect(notifier).not_to have_received(:notify)
  end

  it "skips the weigh-in reminder when already weighed in today" do
    create(:reminder, user: user, kind: "weigh_in", local_time: "12:30")
    create(:weigh_in, user: user, measured_on: Date.new(2026, 10, 19))
    described_class.perform_now(now, notifier: notifier)
    expect(notifier).not_to have_received(:notify)
  end

  describe "meal photo reminders" do
    let!(:lunch) { create(:reminder, user: user, kind: "meal", meal_type: "lunch", local_time: "12:30") }

    it "nudges for a photo, with the meal type in the push data" do
      described_class.perform_now(now, notifier: notifier)
      expect(notifier).to have_received(:notify).with(
        user, title: "Lunch time 📸", body: "Snap a photo of your meal and I'll estimate the calories.", data: { type: "reminder", kind: "meal", meal_type: "lunch" }
      )
    end

    it "stays quiet while a fast has not reached its goal" do
      user.fasts.create!(protocol: "16_8", started_at: now - 10.hours)
      described_class.perform_now(now, notifier: notifier)
      expect(notifier).not_to have_received(:notify)
    end

    it "reminds once the fasting goal is reached" do
      user.fasts.create!(protocol: "12_12", started_at: now - 13.hours)
      described_class.perform_now(now, notifier: notifier)
      expect(notifier).to have_received(:notify)
    end

    it "skips a meal that is already logged today" do
      create(:meal_log, user: user, meal_type: "lunch", eaten_on: Date.new(2026, 10, 19))
      described_class.perform_now(now, notifier: notifier)
      expect(notifier).not_to have_received(:notify)
    end
  end
end
