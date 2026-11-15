require "rails_helper"

RSpec.describe "Auth", type: :request do
  describe "POST /api/v1/auth/google" do
    let(:identity) { GoogleIdToken::Identity.new(sub: "google-sub-1", email: "A@Example.com", name: "Alex") }

    def sign_in_with_google(extra = {})
      post "/api/v1/auth/google", params: { id_token: "tok", time_zone: "Europe/Paris" }.merge(extra), as: :json
    end

    before { allow(GoogleIdToken).to receive(:verify).with("tok").and_return(identity) }

    it "creates a confirmed user with a profile and returns a token" do
      sign_in_with_google

      expect(response).to have_http_status(:created)
      expect(json["token"]).to be_present
      expect(json["user"]).to include("email" => "a@example.com", "name" => "Alex", "email_confirmed" => true)
      user = User.last
      expect(user.google_sub).to eq("google-sub-1")
      expect(user.profile).to be_present
    end

    it "signs in the existing account on later visits without creating another" do
      sign_in_with_google
      expect { sign_in_with_google }.not_to change(User, :count)
      expect(response).to have_http_status(:ok)
      expect(json["token"]).to be_present
    end

    it "links an existing account that has the same email" do
      existing = create(:user, email: "a@example.com")
      expect { sign_in_with_google }.not_to change(User, :count)
      expect(existing.reload.google_sub).to eq("google-sub-1")
      expect(existing.email_confirmed?).to be(true)
    end

    it "sets locale and units from the device at first sign-in" do
      sign_in_with_google(locale: "fr-FR", unit_system: "imperial")
      expect(json["user"]).to include("locale" => "fr", "unit_system" => "imperial")
    end

    it "ignores plan attributes" do
      sign_in_with_google(plan: "premium", user: { plan: "premium" })
      expect(User.last.plan).to eq("free")
    end

    context "free trial" do
      it "gives 3 days of premium to a device that has not had a trial" do
        sign_in_with_google(device_id: "device-abc-123")

        user = User.last
        expect(user.premium?).to be(true)
        expect(user.plan_expires_at).to be_within(1.minute).of(3.days.from_now)
        expect(json["user"]["plan"]).to eq("premium")
        expect(user.trial?).to be(true)
      end

      it "gives no second trial to the same device, even with another account or after account deletion" do
        sign_in_with_google(device_id: "device-abc-123")
        User.last.destroy!
        allow(GoogleIdToken).to receive(:verify).with("tok").and_return(GoogleIdToken::Identity.new(sub: "sub-2", email: "b@example.com", name: "B"))
        sign_in_with_google(device_id: "device-abc-123")

        expect(response).to have_http_status(:created)
        expect(User.find_by!(email: "b@example.com").premium?).to be(false)
      end

      it "gives no trial without a device id" do
        sign_in_with_google
        expect(User.last.premium?).to be(false)
      end
    end

    it "rejects a token Google does not accept" do
      allow(GoogleIdToken).to receive(:verify).with("bad").and_raise(GoogleIdToken::Invalid)
      post "/api/v1/auth/google", params: { id_token: "bad" }, as: :json

      expect(response).to have_http_status(:unauthorized)
      expect(json["error"]["code"]).to eq("invalid_credentials")
      expect(User.count).to eq(0)
    end

    it "no longer offers email/password sign-up or sign-in" do
      post "/api/v1/auth/signup", params: { user: { email: "x@example.com", password: "password123" } }, as: :json
      expect(response).to have_http_status(:not_found)
      post "/api/v1/auth/login", params: { email: "x@example.com", password: "password123" }, as: :json
      expect(response).to have_http_status(:not_found)
    end
  end

  describe "DELETE /api/v1/auth/logout" do
    it "revokes the token" do
      user = create(:user)
      headers = auth_headers(user)

      delete "/api/v1/auth/logout", headers: headers
      expect(response).to have_http_status(:no_content)

      get "/api/v1/account", headers: headers
      expect(response).to have_http_status(:unauthorized)
    end
  end

  describe "GET /api/v1/account/export" do
    it "returns the user's own data, and nobody else's" do
      user = create(:user, name: "Sam")
      create(:meal_log, user: user, name: "Lentil soup")
      create(:weigh_in, user: user, weight_kg: 80)
      user.saved_foods.create!(name: "Mum's couscous", calories: 420)
      Conversation.current_for(user).messages.create!(role: "user", content: "Hello coach")
      create(:meal_log, user: create(:user), name: "Secret cake")

      get "/api/v1/account/export", headers: auth_headers(user)

      expect(response).to have_http_status(:ok)
      expect(response.headers["Cache-Control"]).to include("no-store")
      expect(json["account"]).to include("email" => user.email, "name" => "Sam")
      expect(json["meals"].map { |m| m["name"] }).to eq([ "Lentil soup" ])
      expect(json["weigh_ins"].size).to eq(1)
      expect(json["saved_foods"].first).to include("name" => "Mum's couscous")
      expect(json["coach_messages"].map { |m| m["content"] }).to eq([ "Hello coach" ])
      expect(response.body).not_to include("Secret cake")
      expect(response.body).not_to include("password")
    end

    it "requires a signed-in user" do
      get "/api/v1/account/export"
      expect(response).to have_http_status(:unauthorized)
    end
  end

  describe "DELETE /api/v1/account" do
    it "also deletes saved foods and progress photos with their files" do
      user = create(:user)
      user.saved_foods.create!(name: "Soup", calories: 100)
      photo = user.progress_photos.new(taken_on: user.today)
      photo.photo.attach(io: StringIO.new(ImageHelpers::PNG), filename: "p.png", content_type: "image/png")
      photo.save!

      perform_enqueued_jobs do
        delete "/api/v1/account", headers: auth_headers(user)
      end

      expect(SavedFood.where(user_id: user.id)).to be_empty
      expect(ProgressPhoto.where(user_id: user.id)).to be_empty
      expect(ActiveStorage::Blob.count).to eq(0)
    end

    it "deletes the user and all their data" do
      user = create(:user)
      create(:meal_log, user: user)

      expect { delete "/api/v1/account", headers: auth_headers(user) }.to change(User, :count).by(-1).and change(MealLog, :count).by(-1)
      expect(response).to have_http_status(:no_content)
    end
  end
end
