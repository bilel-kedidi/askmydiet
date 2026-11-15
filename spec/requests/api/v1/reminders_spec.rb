require "rails_helper"

RSpec.describe "Reminders", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  it "creates, lists, updates and deletes" do
    post "/api/v1/reminders", headers: headers, as: :json, params: { reminder: { kind: "meal", local_time: "12:30", days_of_week: [ 1, 2 ] } }
    expect(response).to have_http_status(:created)
    expect(json).to include("local_time" => "12:30", "enabled" => true, "days_of_week" => [ 1, 2 ])
    id = json["id"]

    patch "/api/v1/reminders/#{id}", headers: headers, as: :json, params: { reminder: { enabled: false } }
    expect(json["enabled"]).to be(false)

    get "/api/v1/reminders", headers: headers
    expect(json["data"].size).to eq(1)

    delete "/api/v1/reminders/#{id}", headers: headers
    expect(response).to have_http_status(:no_content)
  end

  it "validates input" do
    post "/api/v1/reminders", headers: headers, as: :json, params: { reminder: { kind: "nap", local_time: "12:30" } }
    expect(response).to have_http_status(:unprocessable_content)
    expect(json["error"]["details"]).to include("kind")
  end

  it "is scoped to the current user" do
    other = create(:reminder)
    get "/api/v1/reminders/#{other.id}", headers: headers
    expect(response).to have_http_status(:not_found)
  end

  describe "POST /reminders/defaults" do
    let(:user) { create(:user) }
    let(:headers) { auth_headers(user) }

    it "creates lunch and dinner photo reminders once" do
      post "/api/v1/reminders/defaults", headers: headers
      expect(response).to have_http_status(:ok)
      expect(json["data"].map { |r| [ r["meal_type"], r["local_time"] ] }).to contain_exactly([ "lunch", "12:30" ], [ "dinner", "19:30" ])

      post "/api/v1/reminders/defaults", headers: headers
      expect(json["data"]).to be_empty
      expect(user.reminders.count).to eq(2)
    end

    it "leaves users who already set a meal reminder alone" do
      create(:reminder, user: user, kind: "meal", local_time: "08:00")
      post "/api/v1/reminders/defaults", headers: headers
      expect(user.reminders.count).to eq(1)
    end
  end
end
