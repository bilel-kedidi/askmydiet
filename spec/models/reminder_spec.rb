require "rails_helper"

RSpec.describe Reminder do
  let(:user) { create(:user, time_zone: "Europe/Paris") }
  # Monday 2026-10-19, 12:35 in Paris = 10:35 UTC (CEST, UTC+2)
  let(:now) { Time.utc(2026, 10, 19, 10, 35) }

  def reminder(**attrs) = build(:reminder, user: user, local_time: "12:30", **attrs)

  it "is due shortly after its local time on a selected weekday" do
    expect(reminder(days_of_week: [ 1 ]).due?(now)).to be(true)
  end

  it "is not due before its time" do
    expect(reminder.due?(Time.utc(2026, 10, 19, 10, 20))).to be(false)
  end

  it "stops being due once past the grace period" do
    expect(reminder.due?(Time.utc(2026, 10, 19, 10, 41))).to be(false)
  end

  it "respects weekdays in the user's time zone" do
    expect(reminder(days_of_week: [ 2, 3 ]).due?(now)).to be(false)
  end

  it "is not due again once sent today" do
    expect(reminder(last_sent_on: Date.new(2026, 10, 19)).due?(now)).to be(false)
  end

  it "validates kind and weekdays" do
    r = reminder(kind: "nap", days_of_week: [ 8 ])
    expect(r).not_to be_valid
    expect(r.errors.attribute_names).to include(:kind, :days_of_week)
  end
end
