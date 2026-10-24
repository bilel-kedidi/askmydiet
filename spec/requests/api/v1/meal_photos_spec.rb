require "rails_helper"

RSpec.describe "Meal estimates and photos", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }
  let(:estimate) do
    { is_food: true, name: "Oatmeal with banana", meal_type: "breakfast", confidence: "high", notes: "Portion looks standard.",
      items: [ { name: "Oatmeal", portion: "1 bowl", calories: 250 }, { name: "Banana", portion: "1 medium", calories: 105 } ], total_calories: 355 }.to_json
  end

  def stub_llm(text = estimate)
    llm = FakeLlm.new([ FakeLlm.text(text) ])
    allow(Coach::LlmClient).to receive(:new).and_return(llm)
    llm
  end

  describe "POST /meal_estimates" do
    it "estimates from a description (no photo stored)" do
      stub_llm
      post "/api/v1/meal_estimates", headers: headers, params: { description: "oatmeal and a banana" }

      expect(response).to have_http_status(:ok)
      expect(json["estimate"]).to include("name" => "Oatmeal with banana", "calories" => 355, "meal_type" => "breakfast", "confidence" => "high")
      expect(json["photo_signed_id"]).to be_nil
      expect(ActiveStorage::Blob.count).to eq(0)
    end

    it "estimates from a photo and returns a signed id for saving it later" do
      stub_llm
      post "/api/v1/meal_estimates", headers: headers, params: { photo: png_upload }

      expect(response).to have_http_status(:ok)
      expect(json["photo_signed_id"]).to be_present
      blob = ActiveStorage::Blob.last
      expect(blob.content_type).to eq("image/png")
      expect(blob.metadata["user_id"]).to eq(user.id)
    end

    it "requires a photo or a description, and authentication" do
      post "/api/v1/meal_estimates", headers: headers
      expect(response).to have_http_status(:unprocessable_content)
      post "/api/v1/meal_estimates", params: { description: "x" }
      expect(response).to have_http_status(:unauthorized)
    end

    it "rejects non-image files, spoofed types and oversized photos" do
      stub_llm
      post "/api/v1/meal_estimates", headers: headers, params: { photo: png_upload(bytes: "<html>not an image</html>", type: "image/png", name: "x.png") }
      expect(response).to have_http_status(:unprocessable_content)
      expect(json["error"]["code"]).to eq("invalid_photo")

      big = ImageHelpers::PNG + ("0" * 6.megabytes)
      post "/api/v1/meal_estimates", headers: headers, params: { photo: png_upload(bytes: big) }
      expect(json["error"]["message"]).to match(/too large/)
      expect(ActiveStorage::Blob.count).to eq(0)
    end

    it "answers 422 not_food and stores nothing" do
      stub_llm({ is_food: false, name: "", meal_type: "snack", confidence: "high", notes: "", items: [], total_calories: 0 }.to_json)
      post "/api/v1/meal_estimates", headers: headers, params: { photo: png_upload }

      expect(response).to have_http_status(:unprocessable_content)
      expect(json["error"]["code"]).to eq("not_food")
      expect(ActiveStorage::Blob.count).to eq(0)
    end

    it "answers 503 (not 500) when the model call fails" do
      broken = instance_double(Coach::LlmClient)
      allow(broken).to receive(:complete).and_raise(Anthropic::Errors::APIConnectionError.new(url: URI("https://api.anthropic.com"), message: "down"))
      allow(Coach::LlmClient).to receive(:new).and_return(broken)

      post "/api/v1/meal_estimates", headers: headers, params: { description: "x" }
      expect(response).to have_http_status(:service_unavailable)
      expect(json["error"]["code"]).to eq("estimate_unavailable")
    end

    it "is disabled in wellbeing mode" do
      user.enter_coach_safety_mode!
      stub_llm
      post "/api/v1/meal_estimates", headers: headers, params: { description: "x" }
      expect(response).to have_http_status(:service_unavailable)
      expect(json["error"]["message"]).to match(/wellbeing/)
    end

    it "limits estimates per day and per minute" do
      stub_llm
      Coach::RateLimiter::ESTIMATE_BURST.times do
        CoachUsage.record!(user: user, conversation: nil, purpose: "meal_estimate", model: "claude-sonnet-5-5", usage: { input_tokens: 1, output_tokens: 1 })
      end
      post "/api/v1/meal_estimates", headers: headers, params: { description: "x" }
      expect(response).to have_http_status(:too_many_requests)
      expect(response.headers["Retry-After"]).to be_present

      CoachUsage.update_all(created_at: 2.hours.ago)
      (Coach::RateLimiter::ESTIMATES_PER_DAY - Coach::RateLimiter::ESTIMATE_BURST).times do
        CoachUsage.record!(user: user, conversation: nil, purpose: "meal_estimate", model: "claude-sonnet-5-5", usage: { input_tokens: 1, output_tokens: 1 })
      end
      CoachUsage.update_all(created_at: 2.hours.ago)
      post "/api/v1/meal_estimates", headers: headers, params: { description: "x" }
      expect(response).to have_http_status(:too_many_requests)
      expect(json["error"]["details"]["reason"]).to eq("daily_estimates")
    end
  end

  describe "saving a meal with the photo" do
    def estimate_photo
      stub_llm
      post "/api/v1/meal_estimates", headers: headers, params: { photo: png_upload }
      json["photo_signed_id"]
    end

    it "attaches the photo, keeps the estimate details, and serves the photo to the owner only" do
      signed = estimate_photo
      post "/api/v1/meal_logs", headers: headers, as: :json,
           params: { meal_log: { meal_type: "breakfast", name: "Oatmeal with banana", calories: 355, calorie_source: "estimated",
                                 estimate_details: { confidence: "high", items: [ { name: "Oatmeal", calories: 250 } ] }, photo_signed_id: signed } }

      expect(response).to have_http_status(:created)
      expect(json).to include("calorie_source" => "estimated", "has_photo" => true)
      expect(json["estimate_details"]["confidence"]).to eq("high")
      meal = MealLog.find(json["id"])
      expect(json["photo_path"]).to eq("/api/v1/meal_logs/#{meal.id}/photo")

      get json["photo_path"], headers: headers
      expect(response).to have_http_status(:ok)
      expect(response.media_type).to eq("image/png")
      expect(response.body.b).to eq(ImageHelpers::PNG.b)
      expect(response.headers["Cache-Control"]).to include("private")

      get "/api/v1/meal_logs/#{meal.id}/photo"
      expect(response).to have_http_status(:unauthorized)
      get "/api/v1/meal_logs/#{meal.id}/photo", headers: auth_headers(create(:user))
      expect(response).to have_http_status(:not_found)
    end

    it "refuses another user's upload, junk ids, and reusing an attached photo" do
      signed = estimate_photo
      other_headers = auth_headers(create(:user))
      post "/api/v1/meal_logs", headers: other_headers, as: :json,
           params: { meal_log: { meal_type: "lunch", name: "Stolen", calories: 100, photo_signed_id: signed } }
      expect(response).to have_http_status(:unprocessable_content)
      expect(json["error"]["details"]).to include("photo")

      post "/api/v1/meal_logs", headers: headers, as: :json, params: { meal_log: { meal_type: "lunch", name: "x", calories: 100, photo_signed_id: "junk" } }
      expect(response).to have_http_status(:unprocessable_content)

      post "/api/v1/meal_logs", headers: headers, as: :json, params: { meal_log: { meal_type: "lunch", name: "first", calories: 100, photo_signed_id: signed } }
      expect(response).to have_http_status(:created)
      post "/api/v1/meal_logs", headers: headers, as: :json, params: { meal_log: { meal_type: "lunch", name: "second", calories: 100, photo_signed_id: signed } }
      expect(response).to have_http_status(:unprocessable_content)
    end

    it "keeps manual meals working without a photo and reports has_photo false" do
      post "/api/v1/meal_logs", headers: headers, as: :json, params: { meal_log: { meal_type: "lunch", name: "Salad", calories: 400 } }
      expect(json).to include("calorie_source" => "manual", "has_photo" => false, "photo_path" => nil)
      get "/api/v1/meal_logs/#{json['id']}/photo", headers: headers
      expect(response).to have_http_status(:not_found)
    end

    it "deletes the stored photo with the meal" do
      signed = estimate_photo
      post "/api/v1/meal_logs", headers: headers, as: :json, params: { meal_log: { meal_type: "lunch", name: "x", calories: 100, photo_signed_id: signed } }
      id = json["id"]
      expect(ActiveStorage::Blob.count).to eq(1)

      perform_enqueued_jobs { delete "/api/v1/meal_logs/#{id}", headers: headers }
      expect(response).to have_http_status(:no_content)
      expect(ActiveStorage::Blob.count).to eq(0)
    end

    it "deletes photos when the account is deleted" do
      signed = estimate_photo
      post "/api/v1/meal_logs", headers: headers, as: :json, params: { meal_log: { meal_type: "lunch", name: "x", calories: 100, photo_signed_id: signed } }
      perform_enqueued_jobs { delete "/api/v1/account", headers: headers }
      expect(ActiveStorage::Blob.count).to eq(0)
    end
  end

  describe PurgeUnattachedBlobsJob do
    it "purges old unattached uploads and keeps recent ones" do
      old = ActiveStorage::Blob.create_and_upload!(io: StringIO.new("x"), filename: "a.png", content_type: "image/png", identify: false)
      old.update_column(:created_at, 3.days.ago)
      fresh = ActiveStorage::Blob.create_and_upload!(io: StringIO.new("y"), filename: "b.png", content_type: "image/png", identify: false)

      perform_enqueued_jobs { described_class.perform_now }
      expect(ActiveStorage::Blob.exists?(old.id)).to be(false)
      expect(ActiveStorage::Blob.exists?(fresh.id)).to be(true)
    end
  end

  it "does not expose Active Storage's public routes" do
    get "/rails/active_storage/blobs/redirect/abc/x.png"
    expect(response).to have_http_status(:not_found)
    expect(Rails.application.routes.routes.map { |r| r.path.spec.to_s }.grep(/active_storage/)).to be_empty
  end
end
