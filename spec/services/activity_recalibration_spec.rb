require "rails_helper"

RSpec.describe ActivityRecalibration do
  let(:user) { create(:user, time_zone: "UTC") }
  let(:now) { Time.utc(2026, 10, 25, 12, 0) }

  before do
    user.profile.update!(sex: "male", birth_date: Date.new(1990, 5, 1), height_cm: 178, start_weight_kg: 85, target_weight_kg: 75,
                         activity_level: "sedentary", daily_calorie_target: 2000)
    user.update!(health_source: "apple_health", health_connected_at: now)
  end

  def steps_for(days, steps) = days.times { |i| create(:daily_activity, user: user, date: now.to_date - i - 1, steps: steps) }
  def suggestion = described_class.new(user, now: now).call

  it "suggests the next level up when a month of steps is clearly higher, keeping the same deficit" do
    steps_for(20, 11_000) # an "active" pattern, but the user said sedentary
    s = suggestion

    expect(s).to have_attributes(current_level: "sedentary", suggested_level: "light", avg_steps: 11_000, days_with_data: 20, current_calorie_target: 2000)
    maintenance = ->(level) { CalorieSuggestion.new(weight_kg: 85, height_cm: 178, age: 36, sex: "male", activity_level: level, weekly_loss_kg: 0).call.tdee }
    expect(s.suggested_calorie_target).to eq(2000 + maintenance.call("light") - maintenance.call("sedentary"))
  end

  it "moves only one level at a time, in either direction" do
    steps_for(20, 20_000)
    expect(suggestion.suggested_level).to eq("light")

    user.profile.update!(activity_level: "very_active", daily_calorie_target: 3000)
    user.daily_activities.destroy_all
    steps_for(20, 3_000)
    expect(suggestion.suggested_level).to eq("active")
  end

  it "suggests nothing when steps match the chosen level" do
    steps_for(20, 3_000)
    expect(suggestion).to be_nil
  end

  it "needs at least 14 days of data" do
    steps_for(13, 11_000)
    expect(suggestion).to be_nil
    create(:daily_activity, user: user, date: now.to_date - 20, steps: 11_000)
    expect(suggestion).to be_present
  end

  it "never lowers the target below the calorie floor" do
    user.profile.update!(activity_level: "active", daily_calorie_target: Profile::CALORIE_FLOOR + 50)
    steps_for(20, 3_000)
    expect(suggestion.suggested_calorie_target).to eq(Profile::CALORIE_FLOOR)
  end

  it "stays quiet in wellbeing mode, when not connected, after a dismissal, and without a complete profile" do
    steps_for(20, 11_000)

    user.update_column(:coach_safety_until, 1.day.from_now)
    expect(suggestion).to be_present # more steps: a higher target, which wellbeing mode allows
    user.update_column(:coach_safety_until, nil)

    user.update_column(:health_nudge_dismissed_at, now - 10.days)
    expect(suggestion).to be_nil
    user.update_column(:health_nudge_dismissed_at, now - 31.days)
    expect(suggestion).to be_present

    user.profile.update_column(:birth_date, nil)
    expect(suggestion).to be_nil
    user.profile.update_column(:birth_date, Date.new(1990, 5, 1))

    user.update_columns(health_source: nil)
    expect(suggestion).to be_nil
  end

  describe "endpoints", type: :request do
    include ActiveSupport::Testing::TimeHelpers

    let(:headers) { auth_headers(user) }
    around { |example| travel_to(now) { example.run } }

    it "returns the suggestion, and a dismissal silences it for a month" do
      steps_for(20, 11_000)

      get "/api/v1/health/activity_suggestion", headers: headers
      expect(json["suggestion"]).to include("current_level" => "sedentary", "suggested_level" => "light")

      post "/api/v1/health/activity_suggestion/dismiss", headers: headers
      expect(response).to have_http_status(:no_content)
      get "/api/v1/health/activity_suggestion", headers: headers
      expect(json["suggestion"]).to be_nil
    end
  end

  it "never suggests a lower target in wellbeing mode" do
    user.profile.update!(activity_level: "active")
    steps_for(20, 2_000)
    expect(suggestion&.suggested_calorie_target).to be < user.profile.daily_calorie_target
    user.update_column(:coach_safety_until, 1.day.from_now)
    expect(described_class.new(user.reload, now: now).call).to be_nil
  end
end
