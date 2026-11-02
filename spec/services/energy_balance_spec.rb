require "rails_helper"

RSpec.describe EnergyBalance do
  let(:user) { create(:user) }
  let(:today) { user.today }

  before do
    user.profile.update!(sex: "male", height_cm: 180, birth_date: today - 40.years - 10.days, start_weight_kg: 90, target_weight_kg: 80)
  end

  def day(date = today) = described_class.new(user, date..date).days.first

  it "estimates what was burned from resting energy plus logged exercise" do
    bmr = 10 * 90 + 6.25 * 180 - 5 * 40 + 5
    expect(day[:burned]).to eq((bmr * 1.2).round)
    create(:workout_log, user: user, performed_on: today, calories_burned: 300)
    expect(day[:burned]).to eq((bmr * 1.2).round + 300)
  end

  it "prefers the health platform's active calories over logged workouts" do
    resting = day[:burned]
    create(:workout_log, user: user, performed_on: today, calories_burned: 300)
    create(:daily_activity, user: user, date: today, active_kcal: 450, source: "apple_health")
    expect(day[:burned]).to eq(resting + 450)
  end

  it "calls a day a loss day, a gain day or even" do
    burned = day[:burned]
    meal = create(:meal_log, user: user, eaten_on: today, calories: burned - 600)
    expect(day).to include(kind: "loss", balance: -600)
    meal.update!(calories: burned + 400)
    expect(day).to include(kind: "gain", balance: 400)
    meal.update!(calories: burned + 10)
    expect(day[:kind]).to eq("even")
  end

  it "gives no verdict for a day without meals or without a profile" do
    expect(day).to include(kind: nil, balance: nil)
    create(:meal_log, user: user, eaten_on: today)
    user.profile.update!(height_cm: nil)
    expect(day).to include(burned: nil, balance: nil, kind: nil)
  end

  it "uses the weight measured on or before each day" do
    create(:weigh_in, user: user, measured_on: today - 1, weight_kg: 80)
    days = described_class.new(user, (today - 2)..today).days
    expect(days[0][:burned]).to be > days[1][:burned] # 90 kg the day before, 80 kg after
  end

  it "caps the range" do
    expect(described_class.new(user, (today - 400)..today).days.size).to eq(EnergyBalance::MAX_DAYS)
  end
end
