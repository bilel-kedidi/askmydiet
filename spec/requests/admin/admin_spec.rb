require "rails_helper"

RSpec.describe "Admin back office", type: :request do
  include ActiveSupport::Testing::TimeHelpers

  let(:admin) { create(:user, admin: true, email: "boss@example.com", password: "password123") }
  let!(:member) { create(:user, email: "member@example.com") }

  def sign_in(user = admin, password: "password123")
    post "/admin/login", params: { email: user.email, password: password }
  end

  it "redirects visitors to the login page" do
    get "/admin"
    expect(response).to redirect_to("/admin/login")
  end

  it "refuses a non-admin, even with the right password" do
    sign_in(member)
    expect(response).to have_http_status(:unprocessable_entity)
    get "/admin/users"
    expect(response).to redirect_to("/admin/login")
  end

  it "refuses a wrong password" do
    sign_in(admin, password: "nope-nope")
    expect(response).to have_http_status(:unprocessable_entity)
  end

  it "signs an admin in and out" do
    sign_in
    expect(response).to redirect_to("/admin")
    get "/admin"
    expect(response).to have_http_status(:ok)
    delete "/admin/logout"
    get "/admin"
    expect(response).to redirect_to("/admin/login")
  end

  it "expires the session" do
    sign_in
    travel_to(9.hours.from_now) { get "/admin" }
    expect(response).to redirect_to("/admin/login")
  end

  it "does not accept the API bearer token" do
    get "/admin/users", headers: auth_headers(admin)
    expect(response).to redirect_to("/admin/login")
  end

  it "never exposes or accepts the admin flag through the API" do
    patch "/api/v1/account", params: { user: { admin: true } }, headers: auth_headers(member), as: :json
    expect(member.reload.admin).to be(false)
    expect(response.body).not_to include("admin")
  end

  describe "signed in" do
    before { sign_in }

    it "shows the dashboard with coach cost" do
      create(:user).coach_usages.create!(plan: "free", purpose: "chat", model: "claude-haiku-5-5", input_tokens: 10, output_tokens: 5, cost_micros: 100)
      get "/admin"
      expect(response.body).to include("Coach (AI) cost")
    end

    it "lists and filters users" do
      get "/admin/users", params: { q: "member@" }
      expect(response.body).to include("member@example.com")
      expect(response.body).not_to include("/admin/users/#{admin.id}")
    end

    it "grants premium with an expiry" do
      patch "/admin/users/#{member.id}/plan", params: { plan: "premium", days: "30" }
      expect(member.reload.effective_plan).to eq("premium")
      expect(member.plan_expires_at).to be_within(1.minute).of(30.days.from_now)
    end

    it "rejects unknown plans" do
      patch "/admin/users/#{member.id}/plan", params: { plan: "gold" }
      expect(member.reload.plan).to eq("free")
    end

    it "confirms email and clears wellbeing mode" do
      member.enter_coach_safety_mode!
      patch "/admin/users/#{member.id}/confirm_email"
      patch "/admin/users/#{member.id}/clear_safety_mode"
      expect(member.reload.email_confirmed?).to be(true)
      expect(member.coach_safety_mode?).to be(false)
    end

    it "accepts the browser form style (POST with _method)" do
      post "/admin/users/#{member.id}/confirm_email", params: { _method: "patch" }
      expect(member.reload.email_confirmed?).to be(true)
    end

    it "shows a user and deletes them, but not the admin themself" do
      get "/admin/users/#{member.id}"
      expect(response).to have_http_status(:ok)
      expect { delete "/admin/users/#{member.id}" }.to change(User, :count).by(-1)
      expect { delete "/admin/users/#{admin.id}" }.not_to change(User, :count)
    end
  end
end
