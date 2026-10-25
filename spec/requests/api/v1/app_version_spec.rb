require "rails_helper"

RSpec.describe "GET /api/v1/app_version", type: :request do
  it "is public and returns the per-platform versions and store link" do
    get "/api/v1/app_version", params: { platform: "android" }

    expect(response).to have_http_status(:ok)
    expect(json).to include("platform" => "android", "min_supported" => "1.0.0", "latest" => "1.0.0")
    expect(json["store_url"]).to include("play.google.com")
  end

  it "reads versions from the environment" do
    stub_const("ENV", ENV.to_h.merge("APP_MIN_VERSION_IOS" => "1.4.0", "APP_LATEST_VERSION_IOS" => "1.5.2"))
    get "/api/v1/app_version", params: { platform: "ios" }
    expect(json).to include("min_supported" => "1.4.0", "latest" => "1.5.2")
  end

  it "rejects an unknown platform" do
    get "/api/v1/app_version", params: { platform: "windows" }
    expect(response).to have_http_status(:bad_request)
  end

  it "compares versions numerically" do
    expect(AppVersion.compare("1.10.0", "1.9.0")).to eq(1)
    expect(AppVersion.compare("1.2", "1.2.0")).to eq(0)
    expect(AppVersion.compare("1.0.0", "2.0.0")).to eq(-1)
  end
end
