require "rails_helper"

RSpec.describe "Rack::Attack throttles", type: :request do
  before do
    Rack::Attack.enabled = true
    Rack::Attack.cache.store.clear
  end

  after { Rack::Attack.enabled = false }

  def login(email = "a@example.com", ip: "10.0.0.1")
    post "/api/v1/auth/login", params: { email: email, password: "wrong-password" }, env: { "REMOTE_ADDR" => ip }
  end

  it "throttles repeated login attempts per email, even from different IPs, with a JSON 429" do
    8.times { |i| login(ip: "10.0.0.#{i + 1}") }
    login(ip: "10.0.0.99")

    expect(response).to have_http_status(:too_many_requests)
    expect(response.headers["Retry-After"]).to eq("300")
    expect(json["error"]).to include("code" => "rate_limited")
  end

  it "throttles login per IP across different emails" do
    20.times { |i| login("user#{i}@example.com") }
    login("another@example.com")
    expect(response).to have_http_status(:too_many_requests)
  end

  it "throttles the data export per IP" do
    user = create(:user)
    5.times { get "/api/v1/account/export", headers: auth_headers(user), env: { "REMOTE_ADDR" => "10.1.1.1" } }
    expect(response).to have_http_status(:ok)
    get "/api/v1/account/export", headers: auth_headers(user), env: { "REMOTE_ADDR" => "10.1.1.1" }
    expect(response).to have_http_status(:too_many_requests)
  end

  it "throttles signups per IP" do
    10.times { |i| post "/api/v1/auth/signup", params: { user: { email: "n#{i}@example.com", password: "password123" } }, env: { "REMOTE_ADDR" => "10.0.0.5" } }
    post "/api/v1/auth/signup", params: { user: { email: "late@example.com", password: "password123" } }, env: { "REMOTE_ADDR" => "10.0.0.5" }
    expect(response).to have_http_status(:too_many_requests)
  end

  it "throttles password reset emails per address" do
    5.times { |i| post "/api/v1/auth/password_reset", params: { email: "x@example.com" }, env: { "REMOTE_ADDR" => "10.0.1.#{i}" } }
    post "/api/v1/auth/password_reset", params: { email: "x@example.com" }, env: { "REMOTE_ADDR" => "10.0.1.9" }
    expect(response).to have_http_status(:too_many_requests)
  end

  it "never throttles the health check" do
    350.times { get "/up" }
    expect(response).to have_http_status(:ok)
  end

  it "lets other clients through when one is throttled" do
    21.times { login }
    login("fresh@example.com", ip: "10.9.9.9")
    expect(response).to have_http_status(:unauthorized)
  end
end
