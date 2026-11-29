require "rails_helper"

RSpec.describe "Fasting", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  def start(protocol, **extra) = post("/api/v1/fasts", headers: headers, as: :json, params: { fast: { protocol: protocol, **extra } })

  it "starts a free protocol, reports the countdown and ends it" do
    start("16_8")
    expect(response).to have_http_status(:created)
    expect(json).to include("protocol" => "16_8", "target_hours" => 16, "completed" => false)

    get "/api/v1/fasts/current", headers: headers
    expect(json["fast"]["id"]).to be_present
    expect(json["protocols"].find { |p| p["key"] == "omad" }).to include("premium" => true, "available" => false)

    post "/api/v1/fasts/end", headers: headers
    expect(response).to have_http_status(:ok)
    expect(json["ended_at"]).to be_present
    get "/api/v1/fasts/current", headers: headers
    expect(json["fast"]).to be_nil
  end

  it "marks a fast completed once the target is reached" do
    start("12_12", started_at: 13.hours.ago.iso8601)
    expect(json["completed"]).to be(true)
  end

  it "keeps longer and custom plans for premium" do
    start("20_4")
    expect(response).to have_http_status(:forbidden)
    expect(json["error"]).to include("code" => "premium_required")
    start("custom", target_hours: 30)
    expect(response).to have_http_status(:forbidden)

    user.apply_entitlement!(plan: "premium")
    start("custom", target_hours: 30)
    expect(response).to have_http_status(:created)
    expect(json["target_hours"]).to eq(30)
  end

  it "allows one running fast at a time and validates the length" do
    start("14_10")
    start("16_8")
    expect(response).to have_http_status(:conflict)
    post "/api/v1/fasts/end", headers: headers
    user.apply_entitlement!(plan: "premium")
    start("custom", target_hours: 200)
    expect(response).to have_http_status(:unprocessable_content)
  end

  it "lists history and hides other users' fasts" do
    start("16_8")
    post "/api/v1/fasts/end", headers: headers
    other = Fast.create!(user: create(:user), protocol: "16_8")
    get "/api/v1/fasts", headers: headers
    expect(json["data"].size).to eq(1)
    delete "/api/v1/fasts/#{other.id}", headers: headers
    expect(response).to have_http_status(:not_found)
  end

  describe "a fast someone forgot to stop" do
    let!(:fast) { user.fasts.create!(protocol: "16_8", started_at: 30.hours.ago.change(usec: 0)) }

    it "ends at the time the user gives, not now" do
      stopped = fast.started_at + 16.hours
      post "/api/v1/fasts/end", headers: headers, as: :json, params: { ended_at: stopped.iso8601 }
      expect(response).to have_http_status(:ok)
      expect(fast.reload.ended_at).to eq(stopped)
      expect(json).to include("completed" => true, "elapsed_seconds" => 16 * 3600)
    end

    it "counts ending at the goal time the app shows as completed" do
      started = 20.hours.ago # with a fraction of a second
      fast.update!(started_at: started)
      expect(fast.reload.started_at.usec).to eq(0)
      get "/api/v1/fasts/current", headers: headers
      goal_shown = Time.zone.parse(json["fast"]["goal_at"])
      post "/api/v1/fasts/end", headers: headers, as: :json, params: { ended_at: goal_shown.iso8601 }
      expect(json["completed"]).to be(true)
    end

    it "refuses an end before the start, in the future or unreadable" do
      [ 31.hours.ago.iso8601, 1.hour.from_now.iso8601, "yesterday" ].each do |value|
        post "/api/v1/fasts/end", headers: headers, as: :json, params: { ended_at: value }
        expect(response).to have_http_status(:unprocessable_content), value
      end
      expect(fast.reload.ended_at).to be_nil
    end

    it "reports a meal logged during the fast, but never ends the fast because of it" do
      create(:meal_log, user: user, logged_at: 29.5.hours.ago, eaten_on: user.today) # within the first hour: the last meal before
      get "/api/v1/fasts/current", headers: headers
      expect(json["meal_logged_at"]).to be_nil

      create(:meal_log, user: user, logged_at: 2.days.ago, eaten_on: user.today - 3) # older than the fast
      meal = create(:meal_log, user: user, eaten_on: user.today)
      get "/api/v1/fasts/current", headers: headers
      expect(Time.zone.parse(json["meal_logged_at"])).to be_within(1.second).of(meal.logged_at)
      expect(json["fast"]["ended_at"]).to be_nil
    end

    it "ignores a meal typed in for an earlier day" do
      create(:meal_log, user: user, eaten_on: user.today - 2)
      get "/api/v1/fasts/current", headers: headers
      expect(json["meal_logged_at"]).to be_nil
    end
  end

  describe "in wellbeing mode" do
    before { user.enter_coach_safety_mode! }

    it "locks fasts longer than 16 hours, even for premium, and never sends to the paywall" do
      user.apply_entitlement!(plan: "premium")
      get "/api/v1/fasts/current", headers: headers
      expect(json["wellbeing_max_hours"]).to eq(16)
      locked = json["protocols"].to_h { |p| [ p["key"], p["locked"] ] }
      expect(locked).to include("12_12" => nil, "14_10" => nil, "16_8" => nil, "18_6" => "wellbeing", "omad" => "wellbeing", "custom" => "wellbeing")

      start("18_6")
      expect(response).to have_http_status(:forbidden)
      expect(json["error"]).to include("code" => "wellbeing_paused", "message" => "While wellbeing mode is on, fasts are limited to 16 hours.")
      start("custom", target_hours: 48)
      expect(response).to have_http_status(:forbidden)
      start("16_8")
      expect(response).to have_http_status(:created)
    end
  end
end
