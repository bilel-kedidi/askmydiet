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

      expect(json["calories"]).to eq("consumed" => 1000, "target" => 2000, "remaining" => 1000, "burned" => nil)
      expect(json["workouts_done"]).to eq(1)
      expect(json["weight"]).to include("latest_kg" => 85.0, "progress_pct" => 50.0)
    end

    it "shows another day when a date is given" do
      create(:meal_log, user: user, eaten_on: today, calories: 600)
      create(:meal_log, user: user, eaten_on: today - 2, calories: 450)
      create(:workout_log, user: user, performed_on: today - 2)

      get "/api/v1/dashboard", params: { date: (today - 2).iso8601 }, headers: headers

      expect(json["date"]).to eq((today - 2).iso8601)
      expect(json["calories"]["consumed"]).to eq(450)
      expect(json["workouts_done"]).to eq(1)
    end

    it "rejects a malformed date" do
      get "/api/v1/dashboard", params: { date: "yesterday" }, headers: headers
      expect(response).to have_http_status(:bad_request)
    end

    it "adds up today's macros with each one's share of the macro calories, and counts meals without them" do
      create(:meal_log, user: user, eaten_on: today, calories: 500, protein_g: 40, carbs_g: 50, fat_g: 15)
      create(:meal_log, user: user, eaten_on: today, calories: 300, protein_g: 10, carbs_g: 20, fat_g: 10)
      create(:meal_log, user: user, eaten_on: today, calories: 100) # typed in by hand
      create(:meal_log, user: user, eaten_on: today - 1, calories: 900, protein_g: 99, carbs_g: 99, fat_g: 99)

      get "/api/v1/dashboard", headers: headers

      expect(json["macros"]).to include("protein_g" => 50.0, "carbs_g" => 70.0, "fat_g" => 25.0, "meals_total" => 3, "meals_without_macros" => 1)
      # 200 + 280 + 225 = 705 kcal of macros
      expect(json["macros"]["share_pct"]).to eq("protein" => 28, "carbs" => 40, "fat" => 32)
    end

    it "gives macro targets from the calorie target, the goal and the latest weight" do
      user.profile.update!(daily_calorie_target: 2000, goal_type: "maintain", start_weight_kg: 70, target_weight_kg: 70)
      create(:weigh_in, user: user, measured_on: today, weight_kg: 70)
      get "/api/v1/dashboard", headers: headers
      # protein 70 kg x 1.4 = 98 g; fat 27% of 2000 kcal = 60 g; carbs fill the remaining 2000 - 392 - 540 = 1068 kcal = 267 g
      expect(json["macros"]["targets"]).to eq("protein_g" => 98, "carbs_g" => 267, "fat_g" => 60)
    end

    it "caps protein at 35% of calories for a heavy user" do
      user.profile.update!(daily_calorie_target: 1911, goal_type: "lose")
      create(:weigh_in, user: user, measured_on: today, weight_kg: 119)
      get "/api/v1/dashboard", headers: headers
      expect(json["macros"]["targets"]).to include("protein_g" => 167, "fat_g" => 57)
    end

    it "gives no targets without a weight, or in wellbeing mode" do
      user.profile.update!(daily_calorie_target: 2000, start_weight_kg: nil)
      get "/api/v1/dashboard", headers: headers
      expect(json["macros"]["targets"]).to be_nil

      user.profile.update!(start_weight_kg: 90)
      user.enter_coach_safety_mode!
      get "/api/v1/dashboard", headers: headers
      expect(json["macros"]["targets"]).to be_present # shown in wellbeing mode too
    end

    it "has no shares before any macros are logged" do
      get "/api/v1/dashboard", headers: headers
      expect(json["macros"]).to include("protein_g" => 0.0, "meals_total" => 0)
      expect(json["macros"]["share_pct"]).to eq("protein" => nil, "carbs" => nil, "fat" => nil)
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

    it "reports the best streak ever and the milestone badge reached" do
      (1..7).each { |n| create(:meal_log, user: user, eaten_on: today - n) }
      [ 20, 21, 22 ].each { |n| create(:meal_log, user: user, eaten_on: today - n) }

      get "/api/v1/dashboard", headers: headers
      expect(json).to include("streak_days" => 7, "best_streak_days" => 7, "streak_milestone" => 7)
    end

    it "keeps the best streak after the current one is broken" do
      (10..14).each { |n| create(:meal_log, user: user, eaten_on: today - n) }

      get "/api/v1/dashboard", headers: headers
      expect(json).to include("streak_days" => 0, "best_streak_days" => 5, "streak_milestone" => nil)
    end

    it "counts the workouts planned for the day" do
      create(:plan_item, user: user, kind: "workout", title: "Run", target_calories: nil, days_of_week: [ user.today.wday ])
      create(:plan_item, user: user, kind: "workout", title: "Yoga", target_calories: nil, days_of_week: [ (user.today.wday + 1) % 7 ])
      get "/api/v1/dashboard", headers: headers
      expect(json["workouts_planned"]).to eq(1)
    end

    it "tells the app when the user is in wellbeing mode" do
      get "/api/v1/dashboard", headers: headers
      expect(json["wellbeing_mode"]).to be(false)

      user.enter_coach_safety_mode!
      get "/api/v1/dashboard", headers: headers
      expect(json["wellbeing_mode"]).to be(true)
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
