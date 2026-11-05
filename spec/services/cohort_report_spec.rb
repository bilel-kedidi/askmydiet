require "rails_helper"

RSpec.describe CohortReport do
  include ActiveSupport::Testing::TimeHelpers

  let(:now) { Time.utc(2026, 11, 18, 12, 0) } # Wednesday
  let(:week) { Date.new(2026, 10, 5) } # a Monday more than 37 days earlier

  def signup(created_at, **attrs) = create(:user, created_at: created_at, **attrs)

  it "counts signups, activation, retention windows, trials and paying users per signup week" do
    on = Time.utc(2026, 10, 6, 9)
    kept = signup(on)
    create(:meal_log, user: kept, eaten_on: on.to_date)
    create(:meal_log, user: kept, eaten_on: on.to_date + 8)  # week 2
    create(:meal_log, user: kept, eaten_on: on.to_date + 31) # week 5
    lapsed = signup(on)
    create(:meal_log, user: lapsed, eaten_on: on.to_date)
    signup(on)
    buyer = signup(on, plan: "premium", plan_expires_at: now + 20.days, trial_converted_at: on + 3.days)
    signup(on, trial_ends_at: on + 3.days)
    sponsored = signup(on, plan: "premium")
    CoachLink.create!(user: sponsored, nutritionist: create(:nutritionist))

    row = described_class.new(weeks: 8, now: now).call.find { |c| c[:week] == week }

    expect(row).to include(signups: 6, activated: 2, d7_eligible: 6, d7_retained: 1, d30_eligible: 6, d30_retained: 1,
                           trials: 2, converted: 1, paying: 1)
    expect(buyer.reload).to be_premium
  end

  it "leaves users too young for a retention window out of its denominator" do
    young = Time.utc(2026, 11, 10, 9) # this week: 8 days old
    signup(young)
    row = described_class.new(weeks: 3, now: now).call.find { |c| c[:week] == Date.new(2026, 11, 9) }

    expect(row).to include(signups: 1, d7_eligible: 0, d30_eligible: 0)
  end
end
