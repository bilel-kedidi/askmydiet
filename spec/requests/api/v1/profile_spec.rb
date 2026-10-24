require "rails_helper"

RSpec.describe "Profile", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  it "requires authentication" do
    get "/api/v1/profile"
    expect(response).to have_http_status(:unauthorized)
  end

  it "shows and updates the profile" do
    patch "/api/v1/profile", headers: headers, as: :json,
          params: { profile: { sex: "male", height_cm: 178, activity_level: "moderate", start_weight_kg: 85.5,
                               target_weight_kg: 75, birth_date: "1990-05-01", daily_calorie_target: 2200 } }
    expect(response).to have_http_status(:ok)

    get "/api/v1/profile", headers: headers
    expect(json).to include("sex" => "male", "height_cm" => 178.0, "start_weight_kg" => 85.5, "daily_calorie_target" => 2200)
  end

  it "refuses a calorie target below the floor" do
    patch "/api/v1/profile", headers: headers, params: { profile: { daily_calorie_target: 800 } }, as: :json
    expect(response).to have_http_status(:unprocessable_content)
    expect(json["error"]["details"]).to include("daily_calorie_target")
  end

  describe "POST /profile/calorie_suggestion" do
    it "reports missing profile data" do
      post "/api/v1/profile/calorie_suggestion", headers: headers
      expect(response).to have_http_status(:unprocessable_content)
      expect(json["error"]["code"]).to eq("incomplete_profile")
      expect(json["error"]["details"]["missing"]).to include("height_cm", "sex")
    end

    it "returns a suggestion and does not save it" do
      user.profile.update!(sex: "male", height_cm: 178, activity_level: "moderate", start_weight_kg: 85,
                           birth_date: user.today - 35.years - 1.day)
      post "/api/v1/profile/calorie_suggestion", headers: headers, params: { weekly_loss_kg: 0.5 }, as: :json

      expect(response).to have_http_status(:ok)
      expect(json).to include("suggested" => 2228, "floor_applied" => false, "calorie_floor" => Profile::CALORIE_FLOOR)
      expect(user.profile.reload.daily_calorie_target).to be_nil
    end
  end
end
