require "rails_helper"

RSpec.describe "User locale over the API", type: :request do
  it "is set at signup from the device language" do
    allow(GoogleIdToken).to receive(:verify).and_return(GoogleIdToken::Identity.new(sub: "s1", email: "fr@example.com", name: "Fr"))
    post "/api/v1/auth/google", params: { id_token: "tok", locale: "fr-FR" }, as: :json
    expect(response).to have_http_status(:created)
    expect(json["user"]["locale"]).to eq("fr")
  end

  it "can be changed, and unsupported languages become English" do
    user = create(:user)
    patch "/api/v1/account", params: { user: { locale: "uk-UA" } }, headers: auth_headers(user), as: :json
    expect(json["locale"]).to eq("uk")
    patch "/api/v1/account", params: { user: { locale: "ja" } }, headers: auth_headers(user), as: :json
    expect(json["locale"]).to eq("en")
  end
end
