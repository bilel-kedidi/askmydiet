require "rails_helper"

RSpec.describe "Photo caching and stored thumbnails", type: :request do
  let(:user) { create(:user, email: "tester@example.com") }
  let(:headers) { auth_headers(user) }
  let(:recipe) { user.recipes.create!(title: "Omelette", servings: 1, ingredients: [ "3 eggs" ], steps: [ "Whisk." ]) }
  let(:picture) { Vips::Image.black(900, 600).new_from_image([ 200, 120, 40 ]).copy(interpretation: :srgb).write_to_buffer(".png") }

  before do
    allow(ENV).to receive(:fetch).and_call_original
    allow(ENV).to receive(:fetch).with("FEATURE_RECIPE_CATALOG", "off").and_return("tester@example.com")
  end

  def upload = post("/api/v1/recipes/#{recipe.id}/photo", headers: headers, params: { photo: png_upload(bytes: picture) })
  def size_of(body) = Vips::Image.new_from_buffer(body, "").then { |i| [ i.width, i.height ] }

  # Records the storage keys read while the block runs.
  def downloads
    keys = []
    ActiveSupport::Notifications.subscribed(->(*, payload) { keys << payload[:key] }, /\Aservice_(streaming_)?download\.active_storage\z/) { yield }
    keys
  end

  it "makes the thumbnail once at upload and then serves it without touching the full photo" do
    upload
    original = recipe.reload.photo.blob.key
    expect(ActiveStorage::VariantRecord.count).to eq(1)

    read = downloads { 3.times { get "/api/v1/recipes/#{recipe.id}/photo", headers: headers, params: { size: "thumb" } } }

    expect(size_of(response.body)).to eq([ 240, 240 ])
    expect(read).not_to include(original)
    expect(ActiveStorage::VariantRecord.count).to eq(1)
  end

  it "makes the missing thumbnail of a photo uploaded earlier on its first request" do
    upload
    ActiveStorage::VariantRecord.find_each(&:destroy)

    get "/api/v1/recipes/#{recipe.id}/photo", headers: headers, params: { size: "thumb" }

    expect(size_of(response.body)).to eq([ 240, 240 ])
    expect(ActiveStorage::VariantRecord.count).to eq(1)
  end

  it "answers 304 without reading storage when the phone's copy is current, separately for each size" do
    upload
    get "/api/v1/recipes/#{recipe.id}/photo", headers: headers
    etag = response.headers["ETag"]

    read = downloads { get "/api/v1/recipes/#{recipe.id}/photo", headers: headers.merge("If-None-Match" => etag) }
    expect(response).to have_http_status(:not_modified)
    expect(read).to be_empty

    get "/api/v1/recipes/#{recipe.id}/photo", headers: headers.merge("If-None-Match" => etag), params: { size: "thumb" }
    expect(response).to have_http_status(:ok)
  end

  it "lets the phone keep a versioned URL for long, and notices a replaced photo" do
    upload
    first = json["photo_version"]
    get "/api/v1/recipes/#{recipe.id}/photo", headers: headers
    expect(response.headers["Cache-Control"]).to eq("max-age=3600, private")
    old_etag = response.headers["ETag"]

    get "/api/v1/recipes/#{recipe.id}/photo", headers: headers, params: { v: first }
    expect(response.headers["Cache-Control"]).to eq("max-age=2592000, private")

    picture.then { post "/api/v1/recipes/#{recipe.id}/photo", headers: headers, params: { photo: png_upload(bytes: Vips::Image.black(500, 500).write_to_buffer(".png")) } }
    expect(json["photo_version"]).not_to eq(first)
    get "/api/v1/recipes/#{recipe.id}/photo", headers: headers.merge("If-None-Match" => old_etag), params: { v: first }
    expect(response).to have_http_status(:ok)
    expect(response.headers["Cache-Control"]).to eq("max-age=3600, private") # an outdated version is not kept for long
  end

  it "deletes the thumbnail with the photo" do
    upload
    perform_enqueued_jobs { delete "/api/v1/recipes/#{recipe.id}/photo", headers: headers }

    expect(ActiveStorage::Blob.count).to eq(0)
    expect(ActiveStorage::VariantRecord.count).to eq(0)
  end

  it "never answers 304 or serves a photo to someone else" do
    meal = create(:meal_log, user: user)
    meal.photo.attach(io: StringIO.new(ImageHelpers::PNG), filename: "m.png", content_type: "image/png", identify: false)
    path = "/api/v1/meal_logs/#{meal.id}/photo"
    get path, headers: headers
    expect(response.headers["Cache-Control"]).to eq("max-age=2592000, private")
    etag = response.headers["ETag"]

    get path, headers: auth_headers(create(:user)).merge("If-None-Match" => etag)
    expect(response).to have_http_status(:not_found)
    get path, headers: { "If-None-Match" => etag }
    expect(response).to have_http_status(:unauthorized)
  end
end
