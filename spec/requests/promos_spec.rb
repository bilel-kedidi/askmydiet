require "rails_helper"

RSpec.describe "Promos", type: :request do
  describe "GET /api/v1/promo" do
    let(:user) { create(:user) }

    it "returns the live promo and the server time to free users" do
      promo = create(:promo)
      get "/api/v1/promo", headers: auth_headers(user)
      expect(json["promo"]).to include("id" => promo.id, "title" => "Half price")
      expect(json["server_time"]).to be_present
    end

    it "returns null when nothing is live (scheduled, ended, disabled)" do
      create(:promo, starts_at: 1.day.from_now, ends_at: 3.days.from_now)
      create(:promo, starts_at: 3.days.ago, ends_at: 1.day.ago)
      create(:promo, enabled: false)
      get "/api/v1/promo", headers: auth_headers(user)
      expect(json["promo"]).to be_nil
    end

    it "shows nothing to paying users but still shows trials" do
      create(:promo)
      user.apply_entitlement!(plan: "premium", expires_at: 1.month.from_now)
      get "/api/v1/promo", headers: auth_headers(user)
      expect(json["promo"]).to be_nil

      user.start_trial!
      get "/api/v1/promo", headers: auth_headers(user)
      expect(json["promo"]).to be_present
    end

    it "picks the promo ending soonest when several overlap" do
      create(:promo, name: "Long", title: "Long", ends_at: 10.days.from_now)
      create(:promo, name: "Soon", title: "Soon", ends_at: 1.day.from_now)
      get "/api/v1/promo", headers: auth_headers(user)
      expect(json["promo"]["title"]).to eq("Soon")
    end

    it "requires sign-in" do
      get "/api/v1/promo"
      expect(response).to have_http_status(:unauthorized)
    end
  end

  describe "admin" do
    let(:admin) { create(:user, admin: true, password: "password123") }
    before { post "/admin/login", params: { email: admin.email, password: "password123" } }

    it "creates a promo" do
      expect {
        post "/admin/promos", params: { promo: { name: "NY", title: "New Year", starts_at: "2026-12-30T00:00", ends_at: "2027-01-02T00:00", enabled: "1" } }
      }.to change(Promo, :count).by(1)
    end

    it "rejects an end before the start and a non-https link" do
      post "/admin/promos", params: { promo: { name: "x", title: "x", starts_at: "2026-12-30T00:00", ends_at: "2026-12-29T00:00", cta_url: "http://a.com" } }
      expect(response).to have_http_status(:unprocessable_entity)
    end

    it "is closed to non-admins" do
      delete "/admin/logout"
      get "/admin/promos"
      expect(response).to redirect_to("/admin/login")
    end
  end
end
