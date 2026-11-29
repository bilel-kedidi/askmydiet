require "rails_helper"

RSpec.describe "Steps", type: :request do
  let(:user) { create(:user, time_zone: "Europe/Paris") }
  let(:headers) { auth_headers(user) }
  let(:today) { user.today }

  def walked(days_ago, steps) = create(:daily_activity, user: user, date: today - days_ago, steps: steps, source: "health_connect")

  def fetch
    get "/api/v1/steps", headers: headers
    json
  end

  def connect = user.update!(health_source: "health_connect", health_connected_at: Time.current)

  it "needs authentication" do
    get "/api/v1/steps"
    expect(response).to have_http_status(:unauthorized)
  end

  it "returns seven empty days before a health platform is connected" do
    expect(fetch).to include("connected" => false, "today" => nil, "average" => nil)
    expect(json["days"].size).to eq(7)
  end

  it "compares the week with the default goal, leaving today out of the average" do
    connect
    walked(0, 1200)
    walked(1, 9000)
    walked(2, 7000)
    walked(9, 30_000) # older than a week

    expect(fetch).to include("target" => 8000, "today" => 1200, "average" => 8000, "days_reached" => 1)
    expect(json["days"].last).to eq("date" => today.iso8601, "steps" => 1200)
    expect(json["days"].map { |d| d["steps"] }).to eq([ nil, nil, nil, nil, 7000, 9000, 1200 ])
  end

  it "uses today for the average when it is the only day with steps" do
    connect
    walked(0, 1200)
    expect(fetch).to include("average" => 1200)
  end

  it "lets the user change the goal, within limits" do
    connect
    patch "/api/v1/profile", headers: headers, as: :json, params: { profile: { daily_step_target: 6000 } }
    expect(json).to include("daily_step_target" => 6000)
    expect(fetch).to include("target" => 6000)

    patch "/api/v1/profile", headers: headers, as: :json, params: { profile: { daily_step_target: 90_000 } }
    expect(response).to have_http_status(:unprocessable_content)
  end

  it "keeps the goal in wellbeing mode: walking is a healthy habit" do
    connect
    walked(1, 12_000)
    user.enter_coach_safety_mode!
    expect(fetch).to include("target" => 8000, "days_reached" => 1, "average" => 12_000)
  end
end
