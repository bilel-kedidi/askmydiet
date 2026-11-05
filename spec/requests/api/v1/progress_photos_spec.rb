require "rails_helper"

RSpec.describe "Progress photos", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  it "stores a photo, lists it newest first and streams it back to its owner" do
    post "/api/v1/progress_photos", headers: headers, params: { photo: png_upload, taken_on: "2026-10-01", note: "Week 1" }
    expect(response).to have_http_status(:created)
    expect(json).to include("taken_on" => "2026-10-01", "note" => "Week 1")
    post "/api/v1/progress_photos", headers: headers, params: { photo: png_upload, taken_on: "2026-11-01" }

    get "/api/v1/progress_photos", headers: headers
    expect(json["data"].map { |p| p["taken_on"] }).to eq(%w[2026-11-01 2026-10-01])

    get json["data"].first["photo_path"], headers: headers
    expect(response).to have_http_status(:ok)
    expect(response.media_type).to eq("image/png")
  end

  it "defaults to today and rejects a missing or non-image upload" do
    post "/api/v1/progress_photos", headers: headers, params: { photo: png_upload }
    expect(json["taken_on"]).to eq(user.today.iso8601)

    post "/api/v1/progress_photos", headers: headers
    expect(response).to have_http_status(:unprocessable_content)

    post "/api/v1/progress_photos", headers: headers, params: { photo: png_upload(bytes: "not an image", type: "text/plain", name: "x.txt") }
    expect(response).to have_http_status(:unprocessable_content)
  end

  it "keeps photos private and deletable" do
    other = create(:user).progress_photos.new(taken_on: user.today)
    other.photo.attach(io: StringIO.new(ImageHelpers::PNG), filename: "p.png", content_type: "image/png")
    other.save!

    get "/api/v1/progress_photos/#{other.id}/photo", headers: headers
    expect(response).to have_http_status(:not_found)
    delete "/api/v1/progress_photos/#{other.id}", headers: headers
    expect(response).to have_http_status(:not_found)

    post "/api/v1/progress_photos", headers: headers, params: { photo: png_upload }
    delete "/api/v1/progress_photos/#{json['id']}", headers: headers
    expect(response).to have_http_status(:no_content)
    expect(user.progress_photos.count).to eq(0)
  end
end
