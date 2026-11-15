require "rails_helper"

RSpec.describe "Rack::Attack throttles", type: :request do
  before do
    Rack::Attack.enabled = true
    Rack::Attack.cache.store.clear
  end

  after { Rack::Attack.enabled = false }

  def login(ip: "10.0.0.1")
    post "/api/v1/auth/google", params: { id_token: "bad" }, env: { "REMOTE_ADDR" => ip }
  end

  it "throttles repeated sign-in attempts per IP with a JSON 429" do
    20.times { login }
    login

    expect(response).to have_http_status(:too_many_requests)
    expect(response.headers["Retry-After"]).to eq("300")
    expect(json["error"]).to include("code" => "rate_limited")
  end

  it "throttles the data export per IP" do
    user = create(:user)
    5.times { get "/api/v1/account/export", headers: auth_headers(user), env: { "REMOTE_ADDR" => "10.1.1.1" } }
    expect(response).to have_http_status(:ok)
    get "/api/v1/account/export", headers: auth_headers(user), env: { "REMOTE_ADDR" => "10.1.1.1" }
    expect(response).to have_http_status(:too_many_requests)
  end

  it "never throttles the health check" do
    350.times { get "/up" }
    expect(response).to have_http_status(:ok)
  end

  it "lets other clients through when one is throttled" do
    21.times { login }
    login(ip: "10.9.9.9")
    expect(response).to have_http_status(:unauthorized)
  end
end
