require "rails_helper"

RSpec.describe "Background AI requests", type: :request do
  include ActiveSupport::Testing::TimeHelpers

  let(:user) { create(:user, email: "tester@example.com") }
  let(:headers) { auth_headers(user) }
  let(:estimate) do
    { is_food: true, name: "Oatmeal", meal_type: "breakfast", confidence: "high", notes: "ok",
      items: [ { name: "Oatmeal", portion: "1 bowl", calories: 250 } ], total_calories: 250 }.to_json
  end

  def stub_llm(text) = allow(Coach::LlmClient).to receive(:new).and_return(FakeLlm.new([ FakeLlm.text(text) ]))
  def work = perform_enqueued_jobs(only: AiRequestJob)

  def poll(id)
    get "/api/v1/ai_requests/#{id}", headers: headers
    json
  end

  describe "meal estimates" do
    def start(**params) = post("/api/v1/meal_estimates", headers: headers, params: { background: "1", **params })

    it "answers at once, estimates in a job and returns the same payload as the in-request call" do
      stub_llm(estimate)
      expect { start(photo: png_upload, description: "porridge") }.to have_enqueued_job(AiRequestJob).on_queue("ai_requests")
      expect(response).to have_http_status(:accepted)
      id = json["id"]
      expect(json).to include("kind" => "meal_estimate", "status" => "pending")
      expect(Coach::LlmClient).not_to have_received(:new)
      expect(poll(id)).to include("status" => "pending")

      work

      expect(poll(id)).to include("status" => "done")
      expect(json["result"]["estimate"]).to include("name" => "Oatmeal", "calories" => 250)
      expect(AiRequest.find(id).input).to eq({}) # the description is not kept

      post "/api/v1/meal_logs", headers: headers, as: :json,
           params: { meal_log: { meal_type: "breakfast", name: "Oatmeal", calories: 250, photo_signed_id: poll(id)["result"]["photo_signed_id"] } }
      expect(json).to include("has_photo" => true)
    end

    it "keeps answering in the request for apps that don't ask for background" do
      stub_llm(estimate)
      post "/api/v1/meal_estimates", headers: headers, params: { description: "porridge" }

      expect(response).to have_http_status(:ok)
      expect(json["estimate"]["name"]).to eq("Oatmeal")
      expect(AiRequest.count).to eq(0)
    end

    it "reports a photo without food with the same code, and deletes the photo" do
      stub_llm({ is_food: false, name: "", meal_type: "snack", confidence: "high", notes: "", items: [], total_calories: 0 }.to_json)
      start(photo: png_upload)
      id = json["id"]
      work
      perform_enqueued_jobs # the photo's purge, queued by the job

      expect(poll(id)).to include("status" => "failed", "error" => include("code" => "not_food", "status" => 422))
      expect(ActiveStorage::Blob.count).to eq(0)
    end

    it "marks the request failed when the model call breaks" do
      broken = instance_double(Coach::LlmClient)
      allow(broken).to receive(:complete).and_raise(Anthropic::Errors::APIConnectionError.new(url: URI("https://api.anthropic.com"), message: "down"))
      allow(Coach::LlmClient).to receive(:new).and_return(broken)
      start(description: "x")
      id = json["id"]
      work

      expect(poll(id)).to include("status" => "failed", "error" => include("code" => "estimate_unavailable"))
    end

    it "limits how many can wait at once, without storing the refused photo" do
      2.times { start(description: "x") }
      expect(response).to have_http_status(:accepted)

      expect { start(photo: png_upload) }.not_to change(ActiveStorage::Blob, :count)
      expect(response).to have_http_status(:conflict)
      expect(json["error"]["code"]).to eq("request_in_progress")
    end

    it "applies the daily limits before queuing anything" do
      Coach::RateLimiter::ESTIMATE_BURST.times do
        CoachUsage.record!(user: user, conversation: nil, purpose: "meal_estimate", model: "claude-sonnet-5-5", usage: { input_tokens: 1, output_tokens: 1 })
      end
      start(description: "x")

      expect(response).to have_http_status(:too_many_requests)
      expect(AiRequest.count).to eq(0)
    end

    it "gives up on a request nobody worked on, and never makes its call late" do
      llm = FakeLlm.new([ FakeLlm.text(estimate) ])
      allow(Coach::LlmClient).to receive(:new).and_return(llm)
      start(description: "x")
      id = json["id"]

      travel(AiRequest::STALE_AFTER + 1.second) do
        expect(poll(id)).to include("status" => "failed", "error" => include("code" => "ai_unavailable"))
        work
      end
      expect(llm.calls).to be_empty
    end

    it "is private to its owner, and goes with the account or after a day" do
      start(description: "x")
      id = json["id"]
      get "/api/v1/ai_requests/#{id}", headers: auth_headers(create(:user))
      expect(response).to have_http_status(:not_found)
      get "/api/v1/ai_requests/#{id}"
      expect(response).to have_http_status(:unauthorized)

      travel(25.hours) { PurgeUnattachedBlobsJob.perform_now }
      expect(AiRequest.count).to eq(0)

      create(:user).tap { |other| AiRequest.start!(other, "meal_estimate", {}) }.destroy!
      expect(AiRequest.count).to eq(0)
    end
  end

  describe "recipe batches" do
    let(:generated) do
      { recipes: [ { title: "Omelette", emoji: "🍳", meal_type: "breakfast", minutes: 10, servings: 1, steps: [ "Whisk." ],
                     ingredients: [ { name: "Eggs", name_en: "eggs", amount: "3", grams: 150, calories: 220, protein_g: 19, carbs_g: 1 } ] } ] }.to_json
    end

    before do
      allow(ENV).to receive(:fetch).and_call_original
      allow(ENV).to receive(:fetch).with("FEATURE_RECIPE_CATALOG", "off").and_return("tester@example.com")
    end

    def start = post("/api/v1/recipe_catalog", headers: headers, as: :json, params: { background: true, meal_type: "breakfast" })

    def configure
      user.profile.update!(recipe_preferences: { "country" => "FR", "diet" => "none", "styles" => [], "allergens" => [], "excluded_foods" => [],
                                                 "equipment" => [ "stove" ], "max_minutes" => 45, "budget" => "medium", "household" => 1 })
    end

    it "generates in a job, one at a time, and returns the recipes" do
      configure
      stub_llm(generated)
      start
      expect(response).to have_http_status(:accepted)
      id = json["id"]
      start
      expect(response).to have_http_status(:conflict)

      work

      expect(poll(id)).to include("status" => "done")
      expect(json["result"]["data"].map { |r| r["title"] }).to eq([ "Omelette" ])
      expect(json["result"]["dropped"]).to eq(0)
    end

    it "refuses at once without preferences" do
      start
      expect(response).to have_http_status(:unprocessable_content)
      expect(json["error"]["code"]).to eq("preferences_required")
      expect(AiRequest.count).to eq(0)
    end
  end
end
