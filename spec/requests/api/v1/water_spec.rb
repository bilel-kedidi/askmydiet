require "rails_helper"

RSpec.describe "Water", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  it "logs water for today and lists it, newest first" do
    post "/api/v1/water_logs", headers: headers, as: :json, params: { water_log: { amount_ml: 250 } }
    expect(response).to have_http_status(:created)
    expect(json).to include("amount_ml" => 250, "logged_on" => user.today.iso8601)

    post "/api/v1/water_logs", headers: headers, as: :json, params: { water_log: { amount_ml: 500 } }
    get "/api/v1/water_logs", headers: headers
    expect(json["data"].map { |w| w["amount_ml"] }).to eq([ 500, 250 ])
  end

  it "rejects zero, negative and absurd amounts" do
    [ 0, -100, 5000 ].each do |ml|
      post "/api/v1/water_logs", headers: headers, as: :json, params: { water_log: { amount_ml: ml } }
      expect(response).to have_http_status(:unprocessable_content)
      expect(json["error"]["details"]).to include("amount_ml")
    end
  end

  it "filters by date range and is scoped to the user" do
    create(:water_log, user: user, logged_on: user.today - 60)
    create(:water_log, user: user)
    create(:water_log)
    get "/api/v1/water_logs", headers: headers
    expect(json["data"].size).to eq(1)
  end

  it "deletes only your own logs" do
    mine = create(:water_log, user: user)
    other = create(:water_log)
    delete "/api/v1/water_logs/#{other.id}", headers: headers
    expect(response).to have_http_status(:not_found)
    delete "/api/v1/water_logs/#{mine.id}", headers: headers
    expect(response).to have_http_status(:no_content)
  end

  describe "target" do
    it "defaults to about 35 ml per kg, rounded to 50 and clamped" do
      expect(user.profile.water_target_ml).to eq(2000) # no weight known
      user.profile.update!(start_weight_kg: 85)
      expect(user.profile.water_target_ml).to eq(3000) # 2975 -> 3000
      user.profile.update!(start_weight_kg: 45)
      expect(user.profile.water_target_ml).to eq(1600)
      user.profile.update!(start_weight_kg: 150)
      expect(user.profile.water_target_ml).to eq(4000)
    end

    it "uses the latest weigh-in and a user override" do
      user.profile.update!(start_weight_kg: 100)
      create(:weigh_in, user: user, measured_on: user.today, weight_kg: 80)
      expect(user.profile.water_target_ml).to eq(2800)
      patch "/api/v1/profile", headers: headers, as: :json, params: { profile: { daily_water_target_ml: 2500 } }
      expect(json).to include("daily_water_target_ml" => 2500, "water_target_ml" => 2500)
    end

    it "validates the override" do
      patch "/api/v1/profile", headers: headers, as: :json, params: { profile: { daily_water_target_ml: 100 } }
      expect(response).to have_http_status(:unprocessable_content)
    end
  end

  it "appears on the dashboard and in the weekly summary" do
    user.profile.update!(start_weight_kg: 80)
    create(:water_log, user: user, amount_ml: 750)
    create(:water_log, user: user, amount_ml: 250)

    get "/api/v1/dashboard", headers: headers
    expect(json["water"]).to eq("consumed_ml" => 1000, "target_ml" => 2800)

    get "/api/v1/summaries/weekly", headers: headers
    expect(json["days"].sum { |d| d["water_ml"] }).to eq(1000)
  end

  it "can be requested as a reminder kind" do
    post "/api/v1/reminders", headers: headers, as: :json, params: { reminder: { kind: "water", local_time: "15:00" } }
    expect(response).to have_http_status(:created)
    expect(build(:reminder, kind: "water").default_title).to eq("Time for a glass of water")
  end
end
