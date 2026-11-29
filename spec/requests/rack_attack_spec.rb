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

  describe "signed-in traffic" do
    let(:user) { create(:user) }
    let(:env) { { "REMOTE_ADDR" => "10.2.2.2" } }
    let(:token_headers) { auth_headers(user) }
    let(:reply) { user.conversations.create!.messages.create!(role: "assistant", content: "", status: "streaming") }

    def poll = get("/api/v1/coach/messages/#{reply.id}", headers: token_headers, env: env)

    it "does not count reply polls against the limit for the rest of the API" do
      320.times { poll }
      expect(response).to have_http_status(:ok)

      get "/api/v1/account", headers: token_headers, env: env
      expect(response).to have_http_status(:ok)
    end

    it "counts polls of a background AI request as polls too" do
      request = AiRequest.start!(user, "meal_estimate", {})
      allow(Rack::Attack.throttles.fetch("overall/token")).to receive(:limit).and_return(2)
      3.times { get "/api/v1/ai_requests/#{request.id}", headers: token_headers, env: env }

      expect(response).to have_http_status(:ok)
    end

    it "still limits runaway polling" do
      allow(Rack::Attack.throttles.fetch("coach_poll/token")).to receive(:limit).and_return(3)
      4.times { poll }

      expect(response).to have_http_status(:too_many_requests)
    end

    it "counts each token separately, even on a shared IP" do
      allow(Rack::Attack.throttles.fetch("overall/token")).to receive(:limit).and_return(2)
      other = auth_headers(create(:user))
      3.times { get "/api/v1/account", headers: token_headers, env: env }
      expect(response).to have_http_status(:too_many_requests)

      get "/api/v1/account", headers: other, env: env
      expect(response).to have_http_status(:ok)
    end

    it "caps an IP that rotates made-up tokens" do
      allow(Rack::Attack.throttles.fetch("ceiling/ip")).to receive(:limit).and_return(3)
      4.times { |i| get "/api/v1/account", headers: { "Authorization" => "Bearer made-up-#{i}" }, env: env }

      expect(response).to have_http_status(:too_many_requests)
    end

    it "keeps the per-IP limit for requests without a token" do
      allow(Rack::Attack.throttles.fetch("overall/ip")).to receive(:limit).and_return(2)
      3.times { get "/api/v1/account", env: env }

      expect(response).to have_http_status(:too_many_requests)
    end
  end
end
