require "rails_helper"

RSpec.describe "Waist measurements and energy balance", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  it "records a waist measurement and replaces it when measured again the same day" do
    post "/api/v1/waist_measurements", headers: headers, as: :json, params: { waist_measurement: { waist_cm: 92.5 } }
    expect(response).to have_http_status(:created)
    post "/api/v1/waist_measurements", headers: headers, as: :json, params: { waist_measurement: { waist_cm: 91 } }
    get "/api/v1/waist_measurements", headers: headers
    expect(json["data"].map { |w| w["waist_cm"] }).to eq([ 91.0 ])
  end

  it "rejects absurd values and other users' records" do
    post "/api/v1/waist_measurements", headers: headers, as: :json, params: { waist_measurement: { waist_cm: 5 } }
    expect(response).to have_http_status(:unprocessable_content)
    other = WaistMeasurement.create!(user: create(:user), waist_cm: 80)
    delete "/api/v1/waist_measurements/#{other.id}", headers: headers
    expect(response).to have_http_status(:not_found)
  end

  it "serves the daily balance" do
    get "/api/v1/energy_balance", headers: headers, params: { from: (user.today - 2).iso8601 }
    expect(json["data"].size).to eq(3)
    expect(json["data"].last).to include("date" => user.today.iso8601, "kind" => nil)
  end
end
