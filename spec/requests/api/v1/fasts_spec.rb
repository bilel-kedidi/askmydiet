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
end
