require "rails_helper"

RSpec.describe ClientAlerts do
  let(:nutritionist) { create(:nutritionist) }

  def client(target: 2000, linked: 10.days.ago)
    create(:user).tap do |u|
      u.profile.update!(daily_calorie_target: target)
      CoachLink.create!(user: u, nutritionist: nutritionist, created_at: linked)
    end
  end

  def alerts_for(*clients) = described_class.new(clients).call

  it "flags a client who stopped logging" do
    quiet = client
    create(:meal_log, user: quiet, eaten_on: quiet.today - 5)
    active = client
    create(:meal_log, user: active, eaten_on: active.today)

    result = alerts_for(quiet, active)
    expect(result.keys).to eq([ quiet.id ])
    expect(result[quiet.id].map(&:kind)).to eq([ :inactive ])
    expect(result[quiet.id].first.text).to include("5 days")
  end

  it "flags someone who never logged, but not right after they joined" do
    never = client
    new_client = client(linked: 1.day.ago)

    result = alerts_for(never, new_client)
    expect(result.keys).to eq([ never.id ])
    expect(result[never.id].first.text).to include("not logged any meal")
  end

  it "flags a recent average far over or under the target" do
    over = client
    under = client
    steady = client
    [ 0, 1, 2 ].each do |n|
      create(:meal_log, user: over, eaten_on: over.today - n, calories: 2600)
      create(:meal_log, user: under, eaten_on: under.today - n, calories: 1000)
      create(:meal_log, user: steady, eaten_on: steady.today - n, calories: 1900)
    end

    result = alerts_for(over, under, steady)
    expect(result[over.id].map(&:kind)).to eq([ :over ])
    expect(result[under.id].map(&:kind)).to eq([ :under ])
    expect(result).not_to have_key(steady.id)
  end

  it "needs a few logged days before judging the average" do
    one_big_day = client
    create(:meal_log, user: one_big_day, eaten_on: one_big_day.today, calories: 4000)
    expect(alerts_for(one_big_day)).to be_empty
  end
end
