require "rails_helper"

RSpec.describe "Recipe catalog (feature flag)", type: :request do
  let(:user) { create(:user, email: "tester@example.com") }
  let(:headers) { auth_headers(user) }
  let(:prefs) { { country: "FR", diet: "none", styles: [ "keto", "eco" ], allergens: [], excluded_foods: [ "mushrooms" ], equipment: [ "oven", "stove" ], max_minutes: 45, budget: "medium", household: 2 } }

  def flag(value)
    allow(ENV).to receive(:fetch).and_call_original
    allow(ENV).to receive(:fetch).with("FEATURE_RECIPE_CATALOG", "off").and_return(value)
  end

  context "when the flag is off" do
    before { flag("off") }

    it "hides every endpoint and says so in the subscription" do
      get "/api/v1/recipe_preferences", headers: headers
      expect(response).to have_http_status(:not_found)
      put "/api/v1/recipe_preferences", headers: headers, as: :json, params: prefs
      expect(response).to have_http_status(:not_found)
      post "/api/v1/recipe_catalog", headers: headers
      expect(response).to have_http_status(:not_found)

      get "/api/v1/subscription", headers: headers
      expect(json["features"]).to include("recipe_catalog" => false)
    end
  end

  context "when the flag lists this account" do
    before { flag("tester@example.com") }

    it "is visible to the account and not to others" do
      get "/api/v1/subscription", headers: headers
      expect(json["features"]).to include("recipe_catalog" => true)
      get "/api/v1/subscription", headers: auth_headers(create(:user))
      expect(json["features"]).to include("recipe_catalog" => false)
    end

    it "saves and returns preferences, and validates them" do
      get "/api/v1/recipe_preferences", headers: headers
      expect(json).to include("configured" => false)

      put "/api/v1/recipe_preferences", headers: headers, as: :json, params: prefs
      expect(response).to have_http_status(:ok)
      get "/api/v1/recipe_preferences", headers: headers
      expect(json).to include("configured" => true)
      expect(json["preferences"]).to include("country" => "FR", "excluded_foods" => [ "mushrooms" ], "styles" => [ "keto", "eco" ], "household" => 2)

      put "/api/v1/recipe_preferences", headers: headers, as: :json, params: prefs.merge(styles: [ "dust" ])
      expect(response).to have_http_status(:unprocessable_content)
      put "/api/v1/recipe_preferences", headers: headers, as: :json, params: prefs.merge(country: "")
      expect(response).to have_http_status(:unprocessable_content)
    end

    it "generates recipes, lists them by source, and asks for preferences first" do
      post "/api/v1/recipe_catalog", headers: headers
      expect(response).to have_http_status(:unprocessable_content)
      expect(json["error"]["code"]).to eq("preferences_required")

      put "/api/v1/recipe_preferences", headers: headers, as: :json, params: prefs
      generated = { recipes: [ { title: "Omelette", emoji: "🍳", meal_type: "breakfast", minutes: 10, servings: 1, steps: [ "Battre." ],
                                 ingredients: [ { name: "Oeufs", name_en: "eggs", amount: "3", grams: 150, calories: 220, protein_g: 19, carbs_g: 1 } ] } ] }
      allow_any_instance_of(Coach::LlmClient).to receive(:complete).and_return(
        Coach::LlmClient::Response.new(content: [ FakeLlm.text(generated.to_json) ], stop_reason: :end_turn, model: "claude-haiku-5-5",
                                       usage: FakeLlm::Usage.dup)
      )
      post "/api/v1/recipe_catalog", headers: headers
      expect(response).to have_http_status(:created)
      expect(json["data"].first).to include("title" => "Omelette", "source" => "catalog", "calories_per_serving" => 220)

      get "/api/v1/recipes", headers: headers, params: { source: "catalog" }
      expect(json["data"].size).to eq(1)
      get "/api/v1/recipes", headers: headers, params: { source: "coach" }
      expect(json["data"]).to be_empty

      post "/api/v1/recipe_catalog", headers: headers
      expect(response).to have_http_status(:too_many_requests)
    end
  end
end
