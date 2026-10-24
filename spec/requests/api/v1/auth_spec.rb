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

  describe "DELETE /api/v1/account" do
    it "deletes the user and all their data" do
      user = create(:user)
      create(:meal_log, user: user)

      expect { delete "/api/v1/account", headers: auth_headers(user) }.to change(User, :count).by(-1).and change(MealLog, :count).by(-1)
      expect(response).to have_http_status(:no_content)
    end
  end
end
