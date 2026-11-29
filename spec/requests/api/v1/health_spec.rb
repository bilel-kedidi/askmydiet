require "rails_helper"

RSpec.describe "Health sync", type: :request do
  let(:user) { create(:user, time_zone: "Europe/Paris") }
  let(:headers) { auth_headers(user) }
  let(:today) { user.today }

  def connect(source = "apple_health", **extra)
    post "/api/v1/health/connect", headers: headers, as: :json, params: { source: source, **extra }
  end

  def sync(**body)
    post "/api/v1/health/sync", headers: headers, as: :json, params: body
  end

  def weight(id, kg, at: Time.current) = { external_id: id, measured_at: at.iso8601, weight_kg: kg }

  describe "connecting" do
    it "starts disconnected, then connects to a known source" do
      get "/api/v1/health", headers: headers
      expect(json).to include("connected" => false, "source" => nil, "share_activity_with_coach" => false)

      connect("health_connect")
      expect(response).to have_http_status(:created)
      expect(json).to include("connected" => true, "source" => "health_connect")
    end

    it "rejects unknown sources and requires authentication" do
      connect("fitbit")
      expect(response).to have_http_status(:unprocessable_content)
      post "/api/v1/health/connect", as: :json, params: { source: "apple_health" }
      expect(response).to have_http_status(:unauthorized)
    end

    it "refuses sync, exports and exports-marking until connected" do
      sync(weights: [])
      expect(response).to have_http_status(:conflict)
      expect(json["error"]["code"]).to eq("not_connected")
      get "/api/v1/health/pending_exports", headers: headers
      expect(response).to have_http_status(:conflict)
    end
  end

  describe "POST /health/sync" do
    before { connect }

    it "creates weights, workouts and daily activity" do
      sync(weights: [ weight("w1", 82.4) ],
           workouts: [ { external_id: "x1", workout_type: "Running", started_at: Time.current.iso8601, duration_min: 35, calories_burned: 320 } ],
           activity: [ { date: today.iso8601, steps: 8421, active_kcal: 410 } ])

      expect(response).to have_http_status(:ok)
      expect(json["weights"]).to include("created" => 1, "invalid" => 0)
      expect(json["workouts"]).to include("created" => 1)
      expect(json["activity"]).to include("created" => 1)

      expect(user.weigh_ins.last).to have_attributes(weight_kg: 82.4, source: "apple_health", external_id: "w1")
      expect(user.workout_logs.last).to have_attributes(workout_type: "Running", duration_min: 35, source: "apple_health", status: "done", performed_on: today)
      expect(user.daily_activities.find_by(date: today)).to have_attributes(steps: 8421, active_kcal: 410, source: "apple_health")
      expect(user.reload.health_last_synced_at).to be_present
    end

    it "is idempotent: sending the same batch again changes nothing" do
      body = { weights: [ weight("w1", 82.4) ], workouts: [ { external_id: "x1", workout_type: "Run", started_at: Time.current.iso8601, duration_min: 30 } ],
               activity: [ { date: today.iso8601, steps: 5000 } ] }
      sync(**body)
      expect { sync(**body) }.not_to change { [ WeighIn.count, WorkoutLog.count, DailyActivity.count ] }
      expect(json["weights"]).to include("created" => 0, "skipped" => 1)
      expect(json["workouts"]).to include("created" => 0, "skipped" => 1)
      expect(json["activity"]).to include("created" => 0, "skipped" => 1)
    end

    it "applies corrections to an already-synced record and updates a day's steps as they grow" do
      sync(weights: [ weight("w1", 82.4) ], workouts: [ { external_id: "x1", workout_type: "Run", started_at: Time.current.iso8601, duration_min: 30 } ],
           activity: [ { date: today.iso8601, steps: 3000 } ])
      sync(weights: [ weight("w1", 82.0) ], workouts: [ { external_id: "x1", workout_type: "Run", started_at: Time.current.iso8601, duration_min: 45 } ],
           activity: [ { date: today.iso8601, steps: 9000 } ])

      expect(json["weights"]).to include("updated" => 1)
      expect(user.weigh_ins.count).to eq(1)
      expect(user.weigh_ins.first.weight_kg).to eq(82.0)
      expect(user.workout_logs.first.duration_min).to eq(45)
      expect(user.daily_activities.first.steps).to eq(9000)
    end

    it "never overwrites a manual weigh-in or duplicates a manually logged workout" do
      create(:weigh_in, user: user, measured_on: today, weight_kg: 83.0)
      create(:workout_log, user: user, performed_on: today, workout_type: "run")

      sync(weights: [ weight("w1", 81.0) ], workouts: [ { external_id: "x1", workout_type: "Run", started_at: Time.current.iso8601, duration_min: 30 } ])

      expect(json["weights"]).to include("created" => 0, "skipped" => 1)
      expect(json["workouts"]).to include("created" => 0, "skipped" => 1)
      expect(user.weigh_ins.sole.weight_kg).to eq(83.0)
      expect(user.workout_logs.count).to eq(1)
    end

    it "keeps the latest measurement when several synced weights land on one day" do
      sync(weights: [ weight("early", 83.0, at: 3.hours.ago), weight("late", 82.2, at: 1.hour.ago), weight("middle", 82.7, at: 2.hours.ago) ])
      expect(user.weigh_ins.count).to eq(1)
      expect(user.weigh_ins.first).to have_attributes(weight_kg: 82.2, external_id: "late")
    end

    it "reports invalid and out-of-range items without failing the batch" do
      sync(weights: [ weight("ok", 82.4), weight("bad", 5.0, at: 2.days.ago), weight("old", 80, at: 3.years.ago), { external_id: "z", measured_at: "yesterday", weight_kg: 80 } ],
           activity: [ { date: "nope", steps: 100 }, { date: today.iso8601, steps: 999_999 } ])

      expect(response).to have_http_status(:ok)
      expect(json["weights"]).to include("created" => 1, "invalid" => 3)
      expect(json["activity"]).to include("created" => 0, "invalid" => 2)
      expect(json["errors"].size).to be >= 4
      expect(user.weigh_ins.count).to eq(1)
    end

    it "caps batch size" do
      sync(activity: Array.new(501) { |i| { date: (today - (i % 300)).iso8601, steps: 1 } })
      expect(response).to have_http_status(:payload_too_large)
    end

    it "only touches the current user's records" do
      other = create(:user)
      other_headers = auth_headers(other)
      post "/api/v1/health/connect", headers: other_headers, as: :json, params: { source: "apple_health" }
      post "/api/v1/health/sync", headers: other_headers, as: :json, params: { weights: [ weight("w1", 70) ] }

      sync(weights: [ weight("w1", 82.4) ]) # same external id, different user
      expect(other.weigh_ins.sole.weight_kg).to eq(70.0)
      expect(user.weigh_ins.sole.weight_kg).to eq(82.4)
    end
  end

  describe "weight out" do
    before { connect }

    it "lists only manual weigh-ins that haven't been written to Health yet, and marks them done" do
      mine = create(:weigh_in, user: user, measured_on: today, weight_kg: 83.0)
      create(:weigh_in, user: user, measured_on: today - 1, weight_kg: 83.5, source: "apple_health", external_id: "from-health", exported_at: Time.current)
      already = create(:weigh_in, user: user, measured_on: today - 2, weight_kg: 84.0)
      already.update!(exported_at: Time.current)

      get "/api/v1/health/pending_exports", headers: headers
      expect(json["data"].map { |w| w["id"] }).to eq([ mine.id ])

      post "/api/v1/health/exported", headers: headers, as: :json, params: { ids: [ mine.id ] }
      expect(json["marked"]).to eq(1)
      get "/api/v1/health/pending_exports", headers: headers
      expect(json["data"]).to be_empty
    end

    it "never queues a synced weight for export (no echo loop)" do
      sync(weights: [ weight("w1", 82.4) ])
      get "/api/v1/health/pending_exports", headers: headers
      expect(json["data"]).to be_empty
    end
  end

  describe "disconnecting" do
    it "deletes everything synced, keeps manual entries, and resets sharing" do
      create(:weigh_in, user: user, measured_on: today - 5, weight_kg: 84.0)
      create(:workout_log, user: user, performed_on: today - 5, workout_type: "swim")
      connect("apple_health", share_activity_with_coach: true)
      sync(weights: [ weight("w1", 82.4) ], workouts: [ { external_id: "x1", workout_type: "Run", started_at: Time.current.iso8601, duration_min: 30 } ],
           activity: [ { date: today.iso8601, steps: 5000 } ])
      patch "/api/v1/health", headers: headers, as: :json, params: { share_activity_with_coach: true }
      expect(json["share_activity_with_coach"]).to be(true)

      delete "/api/v1/health/connection", headers: headers
      expect(response).to have_http_status(:no_content)

      expect(user.weigh_ins.pluck(:source)).to eq([ "manual" ])
      expect(user.workout_logs.pluck(:source)).to eq([ "manual" ])
      expect(user.daily_activities.count).to eq(0)
      expect(user.reload).to have_attributes(health_source: nil, health_connected_at: nil, share_activity_with_coach: false)
    end

    it "deletes synced activity with the account" do
      connect
      sync(activity: [ { date: today.iso8601, steps: 5000 } ])
      expect { delete "/api/v1/account", headers: headers }.to change(DailyActivity, :count).by(-1)
    end
  end

  describe "privacy" do
    it "turns ads off once a health platform is connected, and back on after disconnecting" do
      get "/api/v1/subscription", headers: headers
      expect(json["ads_enabled"]).to be(true)

      connect
      get "/api/v1/subscription", headers: headers
      expect(json["ads_enabled"]).to be(false)

      delete "/api/v1/health/connection", headers: headers
      get "/api/v1/subscription", headers: headers
      expect(json["ads_enabled"]).to be(true)
    end

    it "shows today's steps on the dashboard only when connected" do
      get "/api/v1/dashboard", headers: headers
      expect(json["activity"]).to be_nil

      connect
      sync(activity: [ { date: today.iso8601, steps: 6543, active_kcal: 280 } ])
      get "/api/v1/dashboard", headers: headers
      expect(json["activity"]).to eq("steps" => 6543, "active_kcal" => 280, "step_target" => 8000)
    end

    it "only tells the coach about activity after the user opts in" do
      connect
      sync(activity: [ { date: today.iso8601, steps: 8000 } ])
      context = -> { Coach::ContextBuilder.new(user.reload).call }
      expect(context.call).not_to include("Phone activity")

      patch "/api/v1/health", headers: headers, as: :json, params: { share_activity_with_coach: true }
      expect(context.call).to include("Phone activity (last 7 days): avg 8000 steps/day over 1 days")

      delete "/api/v1/health/connection", headers: headers
      expect(context.call).not_to include("Phone activity")
    end
  end
end
