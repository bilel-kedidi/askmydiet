require "rails_helper"

RSpec.describe "Challenges", type: :request do
  let(:user) { create(:user, time_zone: "Europe/Paris") }
  let(:headers) { auth_headers(user) }
  let(:today) { user.today }

  def board
    get "/api/v1/challenges", headers: headers
    json
  end

  def start(key)
    post "/api/v1/challenges", headers: headers, as: :json, params: { challenge: { key: key } }
  end

  def running(key, days_ago, threshold: nil) = user.challenges.create!(key: key, started_on: today - days_ago, threshold: threshold)

  def meal(days_ago) = create(:meal_log, user: user, eaten_on: today - days_ago)

  it "needs authentication" do
    get "/api/v1/challenges"
    expect(response).to have_http_status(:unauthorized)
  end

  it "offers the habit challenges, none of them about weight or fasting" do
    expect(board).to include("available" => true, "active" => nil, "completed" => [])
    expect(json["catalog"].map { |c| c["key"] }).to eq(%w[log_meals water steps habit])
    expect(json["catalog"].find { |c| c["key"] == "steps" }).to include("needs_health" => true)
  end

  it "starts one challenge and counts what is already logged today" do
    meal(0)
    meal(1) # before the challenge: does not count
    start("log_meals")

    expect(response).to have_http_status(:created)
    expect(json["active"]).to include("done_days" => 1, "today_done" => true, "days_left" => 7, "goal" => 5, "reachable" => true)
    expect(json["active"]["days"].map { |d| d["done"] }).to eq([ true, nil, nil, nil, nil, nil, nil ])

    start("water")
    expect(response).to have_http_status(:conflict)
  end

  it "does not reset after a missed day, and completes on the day the goal is met" do
    running("log_meals", 5)
    [ 5, 4, 2, 1 ].each { |ago| meal(ago) } # day 3 missed
    expect(board["active"]).to include("done_days" => 4, "reachable" => true)

    meal(0)
    expect(board).to include("active" => nil)
    expect(json["completed"]).to eq([ { "key" => "log_meals", "completed_on" => today.iso8601 } ])
    meal_ids = user.meal_logs.ids
    user.meal_logs.where(id: meal_ids).destroy_all
    expect(board["completed"].size).to eq(1) # a badge once won stays
  end

  it "says when the goal is out of reach, then closes without a badge when the window has passed" do
    running("log_meals", 5)
    expect(board["active"]).to include("reachable" => false, "days_left" => 2)

    user.challenges.first.update!(started_on: today - 7)
    expect(board).to include("active" => nil, "completed" => [])
    start("log_meals")
    expect(response).to have_http_status(:created)
  end

  it "keeps the water goal of the day it started" do
    start("water")
    expect(json["active"]["threshold"]).to eq(2000)
    user.water_logs.create!(amount_ml: 1500, logged_on: today)
    expect(board["active"]["done_days"]).to eq(0)
    user.water_logs.create!(amount_ml: 500, logged_on: today)
    expect(board["active"]["done_days"]).to eq(1)
  end

  it "counts steps against the goal, only with a health platform connected" do
    start("steps")
    expect(response).to have_http_status(:conflict)

    user.update!(health_source: "health_connect", health_connected_at: Time.current)
    start("steps")
    create(:daily_activity, user: user, date: today, steps: 7999, source: "health_connect")
    expect(board["active"]).to include("threshold" => 8000, "done_days" => 0)
    user.daily_activities.first.update!(steps: 8000)
    expect(board["active"]["done_days"]).to eq(1)
  end

  it "counts any kind of log for the habit challenge" do
    running("habit", 2)
    meal(2)
    user.water_logs.create!(amount_ml: 250, logged_on: today - 1)
    create(:weigh_in, user: user, measured_on: today)
    expect(board["active"]["done_days"]).to eq(3)
  end

  it "can be stopped, only by its owner" do
    challenge = running("habit", 0)
    delete "/api/v1/challenges/#{challenge.id}", headers: auth_headers(create(:user))
    expect(response).to have_http_status(:not_found)

    delete "/api/v1/challenges/#{challenge.id}", headers: headers
    expect(response).to have_http_status(:no_content)
    expect(board).to include("active" => nil, "completed" => [])
  end

  it "stays open in wellbeing mode: it only rewards habits" do
    user.enter_coach_safety_mode!
    start("water")
    expect(response).to have_http_status(:created)
    expect(board).to include("available" => true)
    expect(json["active"]).to include("key" => "water")
  end

  it "rejects unknown challenges and is part of the account export" do
    start("lose_5kg")
    expect(response).to have_http_status(:unprocessable_content)
    running("habit", 0)
    expect(AccountExport.new(user).call[:challenges].map { |c| c["key"] }).to eq([ "habit" ])
  end
end
