require "rails_helper"

RSpec.describe "Recipe photos (feature flag)", type: :request do
  let(:user) { create(:user, email: "tester@example.com") }
  let(:headers) { auth_headers(user) }
  let(:recipe) { user.recipes.create!(title: "Omelette", servings: 1, ingredients: [ "3 eggs" ], steps: [ "Whisk." ]) }

  def flag(value)
    allow(ENV).to receive(:fetch).and_call_original
    allow(ENV).to receive(:fetch).with("FEATURE_RECIPE_CATALOG", "off").and_return(value)
  end

  it "is hidden while the flag is off" do
    flag("off")
    post "/api/v1/recipes/#{recipe.id}/photo", headers: headers, params: { photo: png_upload }
    expect(response).to have_http_status(:not_found)
    expect(recipe.reload.photo).not_to be_attached
  end

  context "when the flag is on for this account" do
    before { flag("tester@example.com") }

    it "attaches a photo, shows its path on the recipe, streams it to the owner, and removes it" do
      post "/api/v1/recipes/#{recipe.id}/photo", headers: headers, params: { photo: png_upload }
      expect(response).to have_http_status(:created)
      expect(json["photo_path"]).to eq("/api/v1/recipes/#{recipe.id}/photo")

      get "/api/v1/recipes", headers: headers
      expect(json["data"].first["photo_path"]).to eq("/api/v1/recipes/#{recipe.id}/photo")

      get "/api/v1/recipes/#{recipe.id}/photo", headers: headers
      expect(response).to have_http_status(:ok)
      expect(response.media_type).to eq("image/jpeg")

      delete "/api/v1/recipes/#{recipe.id}/photo", headers: headers
      expect(response).to have_http_status(:no_content)
      perform_enqueued_jobs
      get "/api/v1/recipes/#{recipe.id}/photo", headers: headers
      expect(response).to have_http_status(:not_found)
    end

    it "stores a downscaled JPEG whatever was uploaded, and can serve a small thumbnail" do
      big = Vips::Image.black(3000, 2000).new_from_image([ 200, 120, 40 ]).copy(interpretation: :srgb).write_to_buffer(".png")
      post "/api/v1/recipes/#{recipe.id}/photo", headers: headers, params: { photo: png_upload(bytes: big) }
      expect(response).to have_http_status(:created)

      blob = recipe.reload.photo.blob
      expect(blob.content_type).to eq("image/jpeg")
      stored = Vips::Image.new_from_buffer(recipe.photo.download, "")
      expect([ stored.width, stored.height ].max).to eq(1280)
      expect(blob.byte_size).to be < big.bytesize

      get "/api/v1/recipes/#{recipe.id}/photo", headers: headers, params: { size: "thumb" }
      thumb = Vips::Image.new_from_buffer(response.body, "")
      expect([ thumb.width, thumb.height ]).to eq([ 240, 240 ])
    end

    it "rejects a missing or non-image upload and keeps photos private" do
      post "/api/v1/recipes/#{recipe.id}/photo", headers: headers
      expect(response).to have_http_status(:unprocessable_content)
      post "/api/v1/recipes/#{recipe.id}/photo", headers: headers, params: { photo: png_upload(bytes: "not an image", type: "text/plain", name: "x.txt") }
      expect(response).to have_http_status(:unprocessable_content)
      expect(recipe.reload.photo).not_to be_attached

      other = create(:user).recipes.create!(title: "Secret", servings: 1, ingredients: [ "x" ], steps: [ "y" ])
      post "/api/v1/recipes/#{other.id}/photo", headers: headers, params: { photo: png_upload }
      expect(response).to have_http_status(:not_found)
    end
  end
end
