require "rails_helper"

RSpec.describe "Dashboard and summaries", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }
  let(:today) { user.today }

  describe "GET /dashboard" do
    before do
      user.profile.update!(daily_calorie_target: 2000, start_weight_kg: 90, target_weight_kg: 80)
    end

    it "summarises today" do
      create(:meal_log, user: user, eaten_on: today, calories: 600)
      create(:meal_log, user: user, eaten_on: today, calories: 400)
      create(:workout_log, user: user, performed_on: today)
      create(:workout_log, user: user, performed_on: today, status: "skipped")
      create(:weigh_in, user: user, measured_on: today, weight_kg: 85)

      get "/api/v1/dashboard", headers: headers

      expect(json["calories"]).to eq("consumed" => 1000, "target" => 2000, "remaining" => 1000)
      expect(json["workouts_done"]).to eq(1)
      expect(json["weight"]).to include("latest_kg" => 85.0, "progress_pct" => 50.0)
    end

    it "measures progress towards a gain goal, and none when maintaining" do
      user.profile.update!(goal_type: "gain", height_cm: 178, start_weight_kg: 60, target_weight_kg: 70)
      create(:weigh_in, user: user, measured_on: today, weight_kg: 65)
      get "/api/v1/dashboard", headers: headers
      expect(json["weight"]).to include("goal_type" => "gain", "progress_pct" => 50.0)

      user.profile.update!(goal_type: "maintain", target_weight_kg: 60)
      get "/api/v1/dashboard", headers: headers
      expect(json["weight"]).to include("goal_type" => "maintain", "progress_pct" => nil)
    end

    it "counts consecutive logged days and keeps the streak alive before today's first meal" do
      [ 1, 2, 3 ].each { |n| create(:meal_log, user: user, eaten_on: today - n) }
      create(:meal_log, user: user, eaten_on: today - 5)

      get "/api/v1/dashboard", headers: headers
      expect(json["streak_days"]).to eq(3)

      create(:meal_log, user: user, eaten_on: today)
      get "/api/v1/dashboard", headers: headers
      expect(json["streak_days"]).to eq(4)
    end

    it "breaks the streak after a missed day" do
      create(:meal_log, user: user, eaten_on: today - 2)
      get "/api/v1/dashboard", headers: headers
      expect(json["streak_days"]).to eq(0)
    end
  end

  describe "GET /summaries/weekly" do
    it "aggregates a Monday-Sunday week" do
      user.profile.update!(daily_calorie_target: 2000)
      monday = Date.new(2026, 10, 19)
      create(:meal_log, user: user, eaten_on: monday, calories: 1800)
      create(:meal_log, user: user, eaten_on: monday + 2, calories: 2200)
      create(:meal_log, user: user, eaten_on: monday - 1, calories: 999) # previous week
      create(:workout_log, user: user, performed_on: monday + 1)
      create(:workout_log, user: user, performed_on: monday + 3, status: "skipped")
      create(:weigh_in, user: user, measured_on: monday, weight_kg: 85)
      create(:weigh_in, user: user, measured_on: monday + 6, weight_kg: 84.4)

      get "/api/v1/summaries/weekly", params: { week_of: (monday + 3).iso8601 }, headers: headers

      expect(json).to include("from" => "2026-10-19", "to" => "2026-10-25", "avg_calories" => 2000, "days_logged" => 2,
                              "workouts_done" => 1, "workouts_skipped" => 1, "weight_change_kg" => -0.6)
      expect(json["days"].size).to eq(7)
    end
  end
end
