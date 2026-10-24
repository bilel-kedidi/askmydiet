require "rails_helper"

RSpec.describe "Plan", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }
  let(:monday) { Date.new(2026, 10, 19) }

  describe "plan_items CRUD" do
    it "creates, lists, updates and deletes" do
      post "/api/v1/plan_items", headers: headers, as: :json,
           params: { plan_item: { kind: "meal", title: "Lunch", time_of_day: "12:30", days_of_week: [ 1, 2, 3 ], target_calories: 600 } }
      expect(response).to have_http_status(:created)
      id = json["id"]
      expect(json).to include("time_of_day" => "12:30", "days_of_week" => [ 1, 2, 3 ])

      patch "/api/v1/plan_items/#{id}", headers: headers, params: { plan_item: { title: "Big lunch" } }, as: :json
      expect(json["title"]).to eq("Big lunch")

      get "/api/v1/plan_items", headers: headers
      expect(json["data"].size).to eq(1)

      delete "/api/v1/plan_items/#{id}", headers: headers
      expect(response).to have_http_status(:no_content)
    end

    it "validates kind and weekdays" do
      post "/api/v1/plan_items", headers: headers, as: :json,
           params: { plan_item: { kind: "nap", title: "x", days_of_week: [ 9 ] } }
      expect(response).to have_http_status(:unprocessable_content)
      expect(json["error"]["details"]).to include("kind", "days_of_week")
    end

    it "does not expose other users' items" do
      other = create(:plan_item)
      get "/api/v1/plan_items/#{other.id}", headers: headers
      expect(response).to have_http_status(:not_found)
    end
  end

  describe "GET /plan" do
    it "returns the day's active items with log status" do
      lunch = create(:plan_item, user: user, days_of_week: [ 1 ], title: "Lunch")
      run = create(:plan_item, user: user, kind: "workout", title: "Run", days_of_week: [ 1 ], time_of_day: "18:00")
      create(:plan_item, user: user, title: "Weekend brunch", days_of_week: [ 0, 6 ])
      create(:plan_item, user: user, title: "Disabled", days_of_week: [ 1 ], active: false)
      create(:meal_log, user: user, plan_item: lunch, eaten_on: monday)
      create(:workout_log, user: user, plan_item: run, performed_on: monday, status: "skipped")

      get "/api/v1/plan", params: { date: monday.iso8601 }, headers: headers

      expect(json["data"].map { |i| [ i["title"], i["status"] ] }).to eq([ [ "Lunch", "done" ], [ "Run", "skipped" ] ])
    end

    it "marks unlogged items pending" do
      create(:plan_item, user: user, days_of_week: [ 1 ])
      get "/api/v1/plan", params: { date: monday.iso8601 }, headers: headers
      expect(json["data"].first["status"]).to eq("pending")
    end

    it "rejects a malformed date" do
      get "/api/v1/plan", params: { date: "nope" }, headers: headers
      expect(response).to have_http_status(:bad_request)
    end
  end
end
