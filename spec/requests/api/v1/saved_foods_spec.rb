require "rails_helper"

RSpec.describe "My foods", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }
  let(:food) { { name: "Mum's couscous", serving: "1 bowl", calories: 420, protein_g: 14, carbs_g: 70, fat_g: 8 } }

  it "saves, lists (A to Z), edits and deletes a food" do
    post "/api/v1/saved_foods", headers: headers, as: :json, params: { saved_food: food }
    expect(response).to have_http_status(:created)
    id = json["id"]
    post "/api/v1/saved_foods", headers: headers, as: :json, params: { saved_food: { name: "Apple", calories: 80 } }

    get "/api/v1/saved_foods", headers: headers
    expect(json["data"].map { |f| f["name"] }).to eq([ "Apple", "Mum's couscous" ])
    expect(json["data"].last).to include("serving" => "1 bowl", "calories" => 420, "protein_g" => 14.0)

    patch "/api/v1/saved_foods/#{id}", headers: headers, as: :json, params: { saved_food: { calories: 450 } }
    expect(json["calories"]).to eq(450)

    delete "/api/v1/saved_foods/#{id}", headers: headers
    expect(response).to have_http_status(:no_content)
  end

  it "validates values and keeps foods private" do
    post "/api/v1/saved_foods", headers: headers, as: :json, params: { saved_food: { name: "", calories: -1 } }
    expect(response).to have_http_status(:unprocessable_content)

    other = create(:user).saved_foods.create!(name: "Secret", calories: 1)
    get "/api/v1/saved_foods", headers: headers
    expect(json["data"]).to be_empty
    delete "/api/v1/saved_foods/#{other.id}", headers: headers
    expect(response).to have_http_status(:not_found)
  end

  it "caps how many foods a user can save" do
    stub_const("SavedFood::MAX_PER_USER", 1)
    user.saved_foods.create!(name: "One", calories: 1)
    post "/api/v1/saved_foods", headers: headers, as: :json, params: { saved_food: food }
    expect(response).to have_http_status(:unprocessable_content)
  end
end
