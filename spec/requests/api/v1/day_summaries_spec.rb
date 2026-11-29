require "rails_helper"

RSpec.describe "Day summaries", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  it "returns calories per day with what is needed to colour them" do
    user.profile.update!(daily_calorie_target: 1800, goal_type: "lose")
    create(:meal_log, user: user, eaten_on: user.today - 1, calories: 900)
    create(:meal_log, user: user, eaten_on: user.today - 1, calories: 600)
    get "/api/v1/summaries/days", headers: headers, params: { from: (user.today - 2).iso8601, to: user.today.iso8601 }

    expect(json).to include("target" => 1800, "goal_type" => "lose", "wellbeing_mode" => false, "low_intake_kcal" => 700)
    expect(json["days"].map { |d| d["calories"] }).to eq([ 0, 1500, 0 ])
  end

  it "refuses ranges that are reversed or too long" do
    get "/api/v1/summaries/days", headers: headers, params: { from: "2026-11-10", to: "2026-11-01" }
    expect(response).to have_http_status(:unprocessable_content)
    get "/api/v1/summaries/days", headers: headers, params: { from: "2026-01-01", to: "2026-11-01" }
    expect(response).to have_http_status(:unprocessable_content)
  end

  it "adds the estimated calories burned to the dashboard when the profile allows it" do
    get "/api/v1/dashboard", headers: headers
    expect(json["calories"]["burned"]).to be_nil
    user.profile.update!(sex: "female", height_cm: 165, birth_date: Date.new(1992, 4, 1), start_weight_kg: 70)
    get "/api/v1/dashboard", headers: headers
    expect(json["calories"]["burned"]).to be_between(1200, 2000)
  end
end
