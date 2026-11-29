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

  describe "picking reminders in the database" do
    # The database filter may only narrow things down: it must never lose a reminder that Reminder#due? accepts.
    it "sends exactly what Reminder#due? accepts, across time zones, midnight and clock changes" do
      zones = [ "UTC", "Europe/Paris", "America/New_York", "Asia/Kolkata", "Australia/Lord_Howe", "Pacific/Chatham" ]
      times = %w[00:00 00:05 01:00 01:55 02:00 02:25 02:55 03:00 09:30 12:30 12:41 23:50 23:59]
      zones.each do |zone|
        owner = create(:user, time_zone: zone)
        times.each { |time| create(:reminder, user: owner, kind: "workout", local_time: time) }
      end
      moments = [ Time.utc(2026, 10, 19, 10, 35), Time.utc(2026, 10, 25, 0, 58), Time.utc(2026, 10, 25, 1, 3), Time.utc(2026, 3, 29, 1, 3),
                  Time.utc(2026, 11, 1, 6, 4), Time.utc(2026, 3, 8, 7, 4), Time.utc(2026, 10, 19, 0, 3), Time.utc(2026, 10, 18, 23, 59),
                  Time.utc(2026, 10, 19, 12, 41, 30) ]

      moments.each do |moment|
        Reminder.update_all(last_sent_on: nil)
        expected = Reminder.includes(:user).select { |r| r.due?(moment) }.map(&:id)
        described_class.perform_now(moment, notifier: notifier)

        expect(Reminder.where.not(last_sent_on: nil).pluck(:id)).to match_array(expected), "at #{moment}"
      end
    end

    it "does not load reminders that are nowhere near due" do
      5.times { create(:reminder, user: create(:user), local_time: "18:00") }
      loaded = 0
      counter = ->(*, payload) { loaded += payload[:record_count] if payload[:class_name] == "Reminder" }
      ActiveSupport::Notifications.subscribed(counter, "instantiation.active_record") { described_class.perform_now(now, notifier: notifier) }

      expect(loaded).to eq(0)
    end

    it "carries on after a push that fails" do
      create(:reminder, user: user, local_time: "12:30", kind: "workout")
      create(:reminder, user: create(:user, time_zone: "Europe/Paris"), local_time: "12:30", kind: "workout")
      calls = 0
      allow(notifier).to receive(:notify) { (calls += 1) == 1 ? raise("Expo down") : 1 }
      described_class.perform_now(now, notifier: notifier)

      expect(calls).to eq(2)
    end
  end
end
