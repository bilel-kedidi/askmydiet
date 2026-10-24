require "rails_helper"

RSpec.describe "Logs", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  describe "meal_logs" do
    it "creates a meal defaulting to the user's today" do
      post "/api/v1/meal_logs", headers: headers, as: :json,
           params: { meal_log: { meal_type: "lunch", name: "Salad", calories: 450, protein_g: 30.5 } }

      expect(response).to have_http_status(:created)
      expect(json).to include("eaten_on" => user.today.iso8601, "calories" => 450, "protein_g" => 30.5)
    end

    it "filters by date range and isolates users" do
      create(:meal_log, user: user, eaten_on: user.today)
      create(:meal_log, user: user, eaten_on: user.today - 60)
      create(:meal_log, eaten_on: user.today)

      get "/api/v1/meal_logs", headers: headers
      expect(json["data"].size).to eq(1)

      get "/api/v1/meal_logs", params: { from: (user.today - 90).iso8601 }, headers: headers
      expect(json["data"].size).to eq(2)
    end

    it "validates input and refuses another user's plan item" do
      post "/api/v1/meal_logs", headers: headers, as: :json,
           params: { meal_log: { meal_type: "brunch", name: "x", calories: -1, plan_item_id: create(:plan_item).id } }
      expect(response).to have_http_status(:unprocessable_content)
      expect(json["error"]["details"]).to include("meal_type", "calories", "plan_item")
    end

    it "updates and deletes" do
      meal = create(:meal_log, user: user)
      patch "/api/v1/meal_logs/#{meal.id}", headers: headers, params: { meal_log: { calories: 700 } }, as: :json
      expect(json["calories"]).to eq(700)
      delete "/api/v1/meal_logs/#{meal.id}", headers: headers
      expect(response).to have_http_status(:no_content)
    end
  end

  describe "workout_logs" do
    it "logs done and skipped workouts" do
      post "/api/v1/workout_logs", headers: headers, as: :json, params: { workout_log: { workout_type: "run", duration_min: 30 } }
      expect(json).to include("status" => "done", "performed_on" => user.today.iso8601)

      post "/api/v1/workout_logs", headers: headers, as: :json, params: { workout_log: { workout_type: "yoga", status: "skipped" } }
      expect(response).to have_http_status(:created)
    end

    it "rejects an unknown status" do
      post "/api/v1/workout_logs", headers: headers, as: :json, params: { workout_log: { workout_type: "run", status: "maybe" } }
      expect(response).to have_http_status(:unprocessable_content)
    end
  end

  describe "weigh_ins" do
    it "allows one weigh-in per day" do
      post "/api/v1/weigh_ins", headers: headers, as: :json, params: { weigh_in: { weight_kg: 84.2 } }
      expect(response).to have_http_status(:created)
      expect(json["weight_kg"]).to eq(84.2)

      post "/api/v1/weigh_ins", headers: headers, as: :json, params: { weigh_in: { weight_kg: 84.0 } }
      expect(response).to have_http_status(:unprocessable_content)
      expect(json["error"]["details"]).to include("measured_on")
    end

    it "lists newest first" do
      create(:weigh_in, user: user, measured_on: user.today - 2, weight_kg: 85)
      create(:weigh_in, user: user, measured_on: user.today, weight_kg: 84)
      get "/api/v1/weigh_ins", headers: headers
      expect(json["data"].map { |w| w["weight_kg"] }).to eq([ 84.0, 85.0 ])
    end
  end

  describe "devices" do
    let(:token) { "ExponentPushToken[abc123]" }

    it "registers idempotently and unregisters" do
      2.times { post "/api/v1/devices", headers: headers, as: :json, params: { device: { expo_push_token: token, platform: "ios" } } }
      expect(response).to have_http_status(:created)
      expect(user.devices.count).to eq(1)

      delete "/api/v1/devices/#{CGI.escape(token)}", headers: headers
      expect(response).to have_http_status(:no_content)
    end

    it "rejects malformed tokens" do
      post "/api/v1/devices", headers: headers, as: :json, params: { device: { expo_push_token: "nope" } }
      expect(response).to have_http_status(:unprocessable_content)
    end
  end
end
