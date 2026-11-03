require "rails_helper"

RSpec.describe "Goal preview and email confirmation", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  describe "POST /profile/goal_preview" do
    it "suggests a target and returns paces once the profile is complete" do
      post "/api/v1/profile/goal_preview", headers: headers, as: :json,
           params: { height_cm: 178, weight_kg: 90, sex: "male", birth_date: "1990-05-01", activity_level: "moderate", target_weight_kg: 80 }

      expect(response).to have_http_status(:ok)
      expect(json).to include("bmi_category" => "overweight", "target_weight_kg" => 80.0, "kg_to_change" => 10.0)
      expect(json["paces"].size).to eq(4)
      expect(json["paces"].find { |p| p["recommended"] }["daily_calories"]).to be > Profile::CALORIE_FLOOR
    end

    it "works with only height and weight (step 2)" do
      post "/api/v1/profile/goal_preview", headers: headers, as: :json, params: { height_cm: 178, weight_kg: 90 }
      expect(json["suggested_target_kg"]).to eq(76.5)
      expect(json["paces"]).to eq([])
    end

    it "plans a gain and a maintain goal" do
      post "/api/v1/profile/goal_preview", headers: headers, as: :json,
           params: { goal_type: "gain", height_cm: 178, weight_kg: 65, sex: "male", birth_date: "1990-05-01", activity_level: "moderate", target_weight_kg: 70 }
      expect(json).to include("goal_type" => "gain", "kg_to_change" => 5.0)
      expect(json["paces"].map { |p| p["weekly_kg"] }).to eq([ 0.1, 0.25, 0.5 ])

      post "/api/v1/profile/goal_preview", headers: headers, as: :json,
           params: { goal_type: "maintain", height_cm: 178, weight_kg: 65, sex: "male", birth_date: "1990-05-01", activity_level: "moderate" }
      expect(json["paces"].size).to eq(1)
      expect(json["target_weight_kg"]).to eq(65.0)
    end

    it "rejects an unknown goal type" do
      post "/api/v1/profile/goal_preview", headers: headers, as: :json, params: { goal_type: "bulk", height_cm: 178, weight_kg: 65 }
      expect(response).to have_http_status(:unprocessable_content)
      expect(json["error"]["details"]).to include("goal_type")
    end

    it "does not save anything" do
      post "/api/v1/profile/goal_preview", headers: headers, as: :json, params: { height_cm: 178, weight_kg: 90, target_weight_kg: 80 }
      expect(user.profile.reload.target_weight_kg).to be_nil
    end

    it "validates inputs" do
      post "/api/v1/profile/goal_preview", headers: headers, as: :json, params: { height_cm: 20, weight_kg: "abc", sex: "x", birth_date: "nope" }
      expect(response).to have_http_status(:unprocessable_content)
      expect(json["error"]["details"].keys).to include("height_cm", "weight_kg", "sex", "birth_date")
    end

    it "works before sign-up, so the plan can be shown first" do
      post "/api/v1/profile/goal_preview", as: :json, params: { height_cm: 178, weight_kg: 90, sex: "male", birth_date: "1990-01-01", activity_level: "moderate" }
      expect(response).to have_http_status(:ok)
      expect(json["paces"]).not_to be_empty
    end
  end

  describe "email confirmation" do
    it "sends a confirmation email on signup and starts unconfirmed" do
      expect do
        post "/api/v1/auth/signup", as: :json, params: { user: { email: "new@example.com", password: "password123" } }
      end.to have_enqueued_mail(EmailConfirmationMailer, :confirm)
      expect(json["user"]["email_confirmed"]).to be(false)
    end

    it "confirms with a valid token, without needing a session" do
      token = user.generate_token_for(:email_confirmation)
      patch "/api/v1/auth/email_confirmation", as: :json, params: { token: token }
      expect(response).to have_http_status(:no_content)
      expect(user.reload.email_confirmed?).to be(true)

      get "/api/v1/account", headers: headers
      expect(json["email_confirmed"]).to be(true)
    end

    it "rejects invalid tokens and tokens for a changed email" do
      patch "/api/v1/auth/email_confirmation", as: :json, params: { token: "garbage" }
      expect(response).to have_http_status(:unprocessable_content)
      expect(json["error"]["code"]).to eq("invalid_token")

      token = user.generate_token_for(:email_confirmation)
      user.update!(email: "other@example.com")
      patch "/api/v1/auth/email_confirmation", as: :json, params: { token: token }
      expect(response).to have_http_status(:unprocessable_content)
    end

    it "resends only while unconfirmed" do
      expect { post "/api/v1/auth/email_confirmation", headers: headers }.to have_enqueued_mail(EmailConfirmationMailer, :confirm)
      expect(response).to have_http_status(:no_content)

      user.update_column(:email_confirmed_at, Time.current)
      expect { post "/api/v1/auth/email_confirmation", headers: headers }.not_to have_enqueued_mail(EmailConfirmationMailer, :confirm)
    end
  end
end
