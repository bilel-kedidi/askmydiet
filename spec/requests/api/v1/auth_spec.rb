require "rails_helper"

RSpec.describe "Auth", type: :request do
  describe "POST /api/v1/auth/signup" do
    it "creates a user with a profile and returns a token" do
      post "/api/v1/auth/signup", params: { user: { email: "A@Example.com", password: "password123", time_zone: "Europe/Paris" } }, as: :json

      expect(response).to have_http_status(:created)
      expect(json["token"]).to be_present
      expect(json["user"]["email"]).to eq("a@example.com")
      expect(User.last.profile).to be_present
    end

    context "free trial" do
      let(:user_params) { { email: "a@example.com", password: "password123", time_zone: "Europe/Paris" } }

      it "gives 3 days of premium to a device that has not had a trial" do
        post "/api/v1/auth/signup", params: { device_id: "device-abc-123", user: user_params }, as: :json

        user = User.find_by!(email: "a@example.com")
        expect(user.premium?).to be(true)
        expect(user.plan_expires_at).to be_within(1.minute).of(3.days.from_now)
        expect(json["user"]["plan"]).to eq("premium")
        expect(user.trial?).to be(true)
      end

      it "gives no second trial to the same device, even with a new email or after account deletion" do
        post "/api/v1/auth/signup", params: { device_id: "device-abc-123", user: user_params }, as: :json
        User.find_by!(email: "a@example.com").destroy!
        post "/api/v1/auth/signup", params: { device_id: "device-abc-123", user: user_params.merge(email: "b@example.com") }, as: :json

        expect(response).to have_http_status(:created)
        expect(User.find_by!(email: "b@example.com").premium?).to be(false)
      end

      it "gives no trial without a device id" do
        post "/api/v1/auth/signup", params: { user: user_params }, as: :json

        expect(User.find_by!(email: "a@example.com").premium?).to be(false)
      end

      it "does not use up the trial when signup fails" do
        post "/api/v1/auth/signup", params: { device_id: "device-abc-123", user: user_params.merge(email: "bad") }, as: :json
        post "/api/v1/auth/signup", params: { device_id: "device-abc-123", user: user_params }, as: :json

        expect(User.find_by!(email: "a@example.com").premium?).to be(true)
      end
    end

    it "returns validation errors in the standard shape" do
      post "/api/v1/auth/signup", params: { user: { email: "bad", password: "short" } }, as: :json

      expect(response).to have_http_status(:unprocessable_content)
      expect(json["error"]).to include("code" => "validation_failed")
      expect(json["error"]["details"]).to include("email", "password")
    end
  end

  describe "POST /api/v1/auth/login" do
    let!(:user) { create(:user, email: "me@example.com", password: "password123") }

    it "returns a token for valid credentials" do
      post "/api/v1/auth/login", params: { email: "me@example.com", password: "password123" }, as: :json
      expect(response).to have_http_status(:ok)
      expect(json["token"]).to be_present
    end

    it "rejects bad credentials" do
      post "/api/v1/auth/login", params: { email: "me@example.com", password: "nope" }, as: :json
      expect(response).to have_http_status(:unauthorized)
      expect(json["error"]["code"]).to eq("invalid_credentials")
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

  describe "password reset" do
    let!(:user) { create(:user) }

    it "answers 204 for unknown emails without sending mail" do
      expect { post "/api/v1/auth/password_reset", params: { email: "ghost@example.com" }, as: :json }
        .not_to have_enqueued_job
      expect(response).to have_http_status(:no_content)
    end

    it "enqueues a mail for known emails" do
      expect { post "/api/v1/auth/password_reset", params: { email: user.email }, as: :json }
        .to have_enqueued_mail(PasswordResetMailer, :reset)
    end

    it "changes the password with a valid token and revokes sessions" do
      headers = auth_headers(user)
      token = user.generate_token_for(:password_reset)

      patch "/api/v1/auth/password_reset", params: { token: token, password: "newpassword1" }, as: :json
      expect(response).to have_http_status(:no_content)
      expect(User.authenticate_by(email: user.email, password: "newpassword1")).to eq(user)

      get "/api/v1/account", headers: headers
      expect(response).to have_http_status(:unauthorized)
    end

    it "rejects an invalid token" do
      patch "/api/v1/auth/password_reset", params: { token: "garbage", password: "newpassword1" }, as: :json
      expect(response).to have_http_status(:unprocessable_content)
      expect(json["error"]["code"]).to eq("invalid_token")
    end

    it "makes the token single-use" do
      token = user.generate_token_for(:password_reset)
      patch "/api/v1/auth/password_reset", params: { token: token, password: "newpassword1" }, as: :json
      patch "/api/v1/auth/password_reset", params: { token: token, password: "another12345" }, as: :json
      expect(response).to have_http_status(:unprocessable_content)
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
