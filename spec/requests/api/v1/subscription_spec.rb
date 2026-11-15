require "rake"
require "rails_helper"

RSpec.describe "Subscription and plan limits", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  describe "GET /subscription" do
    it "describes the free plan, its limits and today's usage" do
      conversation = Conversation.current_for(user)
      2.times { conversation.messages.create!(role: "user", content: "hi", created_at: 2.minutes.ago) }
      CoachUsage.record!(user: user, conversation: nil, purpose: "meal_estimate", model: "claude-sonnet-5-5", usage: { input_tokens: 1, output_tokens: 1 })

      get "/api/v1/subscription", headers: headers

      expect(response).to have_http_status(:ok)
      expect(json).to include("plan" => "free", "premium" => false, "expires_at" => nil, "upgrade_available" => true)
      expect(json["limits"]).to eq("coach_messages_per_day" => 3, "estimates_per_day" => 1)
      expect(json["usage"]).to eq("coach_messages_today" => 2, "estimates_today" => 1)
      expect(json["features"]).to eq("ai_checkins" => false, "recipe_catalog" => false)
      expect(json["premium_limits"]).to eq("coach_messages_per_day" => 50, "estimates_per_day" => 30, "ai_checkins" => true, "ads" => false)
      expect(json["ads_enabled"]).to be(true)
    end

    it "describes premium, with its expiry" do
      expiry = 30.days.from_now.change(usec: 0)
      user.apply_entitlement!(plan: "premium", expires_at: expiry)
      get "/api/v1/subscription", headers: headers

      expect(json).to include("plan" => "premium", "premium" => true, "upgrade_available" => false)
      expect(Time.zone.parse(json["expires_at"])).to eq(expiry)
      expect(json["limits"]["coach_messages_per_day"]).to eq(50)
    end

    it "requires authentication" do
      get "/api/v1/subscription"
      expect(response).to have_http_status(:unauthorized)
    end
  end

  describe "ads" do
    def ads_enabled
      get "/api/v1/subscription", headers: headers
      json["ads_enabled"]
    end

    it "are on for free users and off for premium users" do
      expect(ads_enabled).to be(true)
      user.apply_entitlement!(plan: "premium")
      expect(ads_enabled).to be(false)
    end

    it "come back when premium lapses" do
      user.apply_entitlement!(plan: "premium", expires_at: 1.day.from_now)
      expect(ads_enabled).to be(false)
      user.update_column(:plan_expires_at, 1.minute.ago)
      expect(ads_enabled).to be(true)
    end

    it "are never shown in wellbeing mode, even on the free plan" do
      user.enter_coach_safety_mode!
      expect(ads_enabled).to be(false)
    end

    it "can be switched off for everyone with ADS_ENABLED=false" do
      allow(ENV).to receive(:fetch).and_call_original
      allow(ENV).to receive(:fetch).with("ADS_ENABLED", "true").and_return("false")
      expect(ads_enabled).to be(false)
    end
  end

  describe "users cannot change their own plan" do
    it "ignores plan attributes on the account endpoint" do
      patch "/api/v1/account", headers: headers, as: :json, params: { user: { plan: "premium", plan_expires_at: 1.year.from_now, name: "Sneaky" } }
      expect(response).to have_http_status(:ok)
      expect(json["name"]).to eq("Sneaky")
      expect(user.reload.plan).to eq("free")
    end

    it "ignores plan attributes at signup" do
      allow(GoogleIdToken).to receive(:verify).and_return(GoogleIdToken::Identity.new(sub: "s1", email: "x@example.com", name: "X"))
      post "/api/v1/auth/google", as: :json, params: { id_token: "tok", plan: "premium", user: { plan: "premium" } }
      expect(response).to have_http_status(:created)
      expect(User.find_by(email: "x@example.com").plan).to eq("free")
    end

    it "exposes the effective plan on the user" do
      get "/api/v1/account", headers: headers
      expect(json["plan"]).to eq("free")
    end
  end

  describe "limits by plan" do
    def send_message
      post "/api/v1/coach/conversation/messages", params: { message: "hi" }, headers: headers, as: :json
    end

    before { allow(Coach::LlmClient).to receive(:new) { FakeLlm.new([ FakeLlm.text("ok") ]) } }

    it "stops a free user at their daily coach limit and says an upgrade would help" do
      PlanLimits.for(user).coach_messages_per_day.times { Conversation.current_for(user).messages.create!(role: "user", content: "x", created_at: 2.minutes.ago) }
      send_message

      expect(response).to have_http_status(:too_many_requests)
      expect(json["error"]["details"]).to include("reason" => "daily_messages", "upgrade" => true)
    end

    it "lets a premium user keep going past the free limit" do
      user.apply_entitlement!(plan: "premium")
      6.times { Conversation.current_for(user).messages.create!(role: "user", content: "x", created_at: 2.minutes.ago) }
      send_message
      expect(response).to have_http_status(:accepted)
    end

    it "does not suggest upgrading a premium user who hit their own limit" do
      user.apply_entitlement!(plan: "premium")
      PlanLimits.for(user).coach_messages_per_day.times { Conversation.current_for(user).messages.create!(role: "user", content: "x", created_at: 2.minutes.ago) }
      send_message
      expect(json["error"]["details"]).to include("reason" => "daily_messages", "upgrade" => false)
    end

    it "limits free estimates sooner than premium ones" do
      allow(Coach::LlmClient).to receive(:new) { FakeLlm.new }
      3.times { CoachUsage.record!(user: user, conversation: nil, purpose: "meal_estimate", model: "claude-sonnet-5-5", usage: { input_tokens: 1, output_tokens: 1 }) }
      CoachUsage.update_all(created_at: 2.hours.ago)

      post "/api/v1/meal_estimates", headers: headers, params: { description: "toast" }
      expect(response).to have_http_status(:too_many_requests)
      expect(json["error"]["details"]).to include("reason" => "daily_estimates", "upgrade" => true)

      user.apply_entitlement!(plan: "premium")
      allow(Coach::LlmClient).to receive(:new) do
        FakeLlm.new([ FakeLlm.text({ is_food: true, name: "Toast", meal_type: "breakfast", confidence: "high", notes: "", total_calories: 90, items: [ { name: "Toast", portion: "1", calories: 90 } ] }.to_json) ])
      end
      post "/api/v1/meal_estimates", headers: headers, params: { description: "toast" }
      expect(response).to have_http_status(:ok)
    end

    it "applies a smaller daily spend cap to free users" do
      CoachUsage.record!(user: user, conversation: nil, purpose: "chat", model: "claude-opus-5-5", usage: { input_tokens: 50_000, output_tokens: 10_000 }) # $0.40
      CoachUsage.update_all(created_at: 2.hours.ago)
      send_message
      expect(json["error"]["details"]).to include("reason" => "daily_budget", "upgrade" => true)

      user.apply_entitlement!(plan: "premium")
      send_message
      expect(response).to have_http_status(:accepted)
    end
  end

  describe "check-ins" do
    let(:notifier) { instance_double(PushNotifier, notify: 1) }
    let(:sunday_6pm) { Time.utc(2026, 10, 25, 17, 5) } # Sunday 18:05 in Paris

    before do
      user.update!(time_zone: "Europe/Paris")
      create(:device, user: user)
    end

    it "sends template check-ins to free users without calling the model" do
      llm = FakeLlm.new
      Coach::Checkins.new(llm: llm, notifier: notifier, now: sunday_6pm).run

      expect(llm.calls).to be_empty
      expect(user.conversations.first.messages.last.content).to match(/Another week done/)
      expect(notifier).to have_received(:notify)
    end

    it "sends personalised check-ins to premium users" do
      user.apply_entitlement!(plan: "premium")
      llm = FakeLlm.new([ FakeLlm.text("Great week! Want to plan Monday?") ])
      Coach::Checkins.new(llm: llm, notifier: notifier, now: sunday_6pm).run

      expect(llm.calls.size).to eq(1)
      expect(user.conversations.first.messages.last.content).to eq("Great week! Want to plan Monday?")
    end
  end
end

RSpec.describe "plan:set rake task" do
  before(:all) { Rails.application.load_tasks unless Rake::Task.task_defined?("plan:set") }

  it "sets and expires plans from the command line" do
    user = create(:user, email: "someone@example.com")
    Rake::Task["plan:set"].reenable
    expect { Rake::Task["plan:set"].invoke("someone@example.com", "premium", "30") }.to output(/premium until/).to_stdout
    expect(user.reload.premium?).to be(true)
    expect(user.plan_expires_at).to be_within(1.minute).of(30.days.from_now)
  end
end
