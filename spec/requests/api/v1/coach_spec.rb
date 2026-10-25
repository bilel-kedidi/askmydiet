require "rails_helper"

RSpec.describe "Coach", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  def stub_llm(*script)
    llm = FakeLlm.new(*script)
    allow(Coach::LlmClient).to receive(:new).and_return(llm)
    llm
  end

  describe "POST /coach/conversation/messages" do
    it "requires authentication" do
      post "/api/v1/coach/conversation/messages", params: { message: "hi" }, as: :json
      expect(response).to have_http_status(:unauthorized)
    end

    it "returns at once with the saved message and a streaming placeholder, without running the model in the request" do
      llm = stub_llm
      post "/api/v1/coach/conversation/messages", params: { message: "I ate eggs" }, headers: headers, as: :json

      expect(response).to have_http_status(:accepted)
      expect(json["message"]).to include("role" => "user", "content" => "I ate eggs", "status" => "complete")
      expect(json["reply"]).to include("role" => "assistant", "content" => "", "status" => "streaming")
      expect(llm.calls).to be_empty
      expect(CoachReplyJob).to have_been_enqueued.with(Conversation.current_for(user).id, json["message"]["id"], json["reply"]["id"])
    end

    it "the job fills the placeholder; polling shows text, tool actions and the final status" do
      stub_llm([ FakeLlm.text("On it."), FakeLlm.tool("log_meal", { name: "Eggs", calories: 300, meal_type: "breakfast" }) ], [ FakeLlm.text("Logged!") ])
      perform_enqueued_jobs { post "/api/v1/coach/conversation/messages", params: { message: "I ate eggs" }, headers: headers, as: :json }
      reply_id = json["reply"]["id"]

      get "/api/v1/coach/messages/#{reply_id}", headers: headers
      expect(json).to include("status" => "complete", "content" => "On it.\n\nLogged!", "kind" => "chat")
      expect(json["tool_events"].first["summary"]).to eq("Logged breakfast: Eggs (300 kcal)")
      expect(user.meal_logs.count).to eq(1)
    end

    it "marks the reply failed (never a 500) when the model call fails, and lets the user try again" do
      broken = instance_double(Coach::LlmClient)
      allow(broken).to receive(:stream).and_raise(StandardError, "api down")
      allow(Coach::LlmClient).to receive(:new).and_return(broken)

      perform_enqueued_jobs { post "/api/v1/coach/conversation/messages", params: { message: "hi" }, headers: headers, as: :json }
      expect(response).to have_http_status(:accepted)

      get "/api/v1/coach/messages/#{json['reply']['id']}", headers: headers
      expect(json).to include("status" => "failed", "error_code" => "coach_unavailable")

      stub_llm([ FakeLlm.text("Back!") ])
      perform_enqueued_jobs { post "/api/v1/coach/conversation/messages", params: { message: "hi again" }, headers: headers, as: :json }
      expect(response).to have_http_status(:accepted)
    end

    it "refuses a second message while a reply is still being written, but not once it has gone stale" do
      stub_llm
      post "/api/v1/coach/conversation/messages", params: { message: "first" }, headers: headers, as: :json
      first_reply = json["reply"]["id"]

      post "/api/v1/coach/conversation/messages", params: { message: "second" }, headers: headers, as: :json
      expect(response).to have_http_status(:conflict)
      expect(json["error"]["code"]).to eq("reply_in_progress")

      Message.find(first_reply).update_column(:updated_at, (Message::STALE_AFTER + 1.second).ago)
      post "/api/v1/coach/conversation/messages", params: { message: "third" }, headers: headers, as: :json
      expect(response).to have_http_status(:accepted)
    end

    it "reports a long-silent streaming reply as failed" do
      stub_llm
      post "/api/v1/coach/conversation/messages", params: { message: "hi" }, headers: headers, as: :json
      Message.find(json["reply"]["id"]).update_column(:updated_at, (Message::STALE_AFTER + 1.second).ago)

      get "/api/v1/coach/messages/#{json['reply']['id']}", headers: headers
      expect(json["status"]).to eq("failed")
    end

    it "rejects blank and oversized messages" do
      post "/api/v1/coach/conversation/messages", params: { message: "  " }, headers: headers, as: :json
      expect(response).to have_http_status(:unprocessable_content)
      post "/api/v1/coach/conversation/messages", params: { message: "x" * 2001 }, headers: headers, as: :json
      expect(response).to have_http_status(:unprocessable_content)
      expect(Message.count).to eq(0)
    end

    it "returns 429 with Retry-After once the daily limit is hit, saving nothing" do
      stub_llm
      conversation = Conversation.current_for(user)
      PlanLimits.for(user).coach_messages_per_day.times { conversation.messages.create!(role: "user", content: "hi", created_at: 2.minutes.ago) }
      before = Message.count

      post "/api/v1/coach/conversation/messages", params: { message: "one more" }, headers: headers, as: :json

      expect(response).to have_http_status(:too_many_requests)
      expect(response.headers["Retry-After"]).to be_present
      expect(json["error"]).to include("code" => "rate_limited")
      expect(Message.count).to eq(before)
    end

    it "answers a crisis message with the safety reply and no model call" do
      llm = stub_llm
      perform_enqueued_jobs { post "/api/v1/coach/conversation/messages", params: { message: "I want to end my life" }, headers: headers, as: :json }

      get "/api/v1/coach/messages/#{json['reply']['id']}", headers: headers
      expect(json).to include("kind" => "safety", "status" => "complete")
      expect(llm.calls).to be_empty
    end
  end

  describe "GET /coach/messages/:id" do
    it "only returns messages from your own conversation" do
      other_message = Conversation.current_for(create(:user)).messages.create!(role: "assistant", content: "secret")
      get "/api/v1/coach/messages/#{other_message.id}", headers: headers
      expect(response).to have_http_status(:not_found)
    end
  end

  describe "GET /coach/conversation" do
    it "returns messages oldest-first with proposals, and paginates" do
      conversation = Conversation.current_for(user)
      55.times { |i| conversation.messages.create!(role: "user", content: "m#{i}", created_at: Time.utc(2026, 10, 1, 0, i)) }
      proposal = user.plan_change_proposals.create!(summary: "s", payload: [ { "action" => "add", "fields" => { "kind" => "meal", "title" => "Snack" } } ], message: conversation.messages.order(:created_at).last)

      get "/api/v1/coach/conversation", headers: headers
      expect(json["data"].size).to eq(50)
      expect(json["data"].last).to include("content" => "m54")
      expect(json["data"].last["proposals"].first).to include("id" => proposal.id, "status" => "pending")
      expect(json["has_more"]).to be(true)

      get "/api/v1/coach/conversation", params: { before: json["data"].first["created_at"] }, headers: headers
      expect(json["data"].map { |m| m["content"] }).to eq(%w[m0 m1 m2 m3 m4])
      expect(json["has_more"]).to be(false)
    end

    it "reports wellbeing mode" do
      user.enter_coach_safety_mode!
      get "/api/v1/coach/conversation", headers: headers
      expect(json["safety_mode"]).to be(true)
    end
  end

  describe "DELETE /coach/conversation" do
    it "permanently deletes the history but keeps accounting" do
      conversation = Conversation.current_for(user)
      conversation.messages.create!(role: "user", content: "private")
      CoachUsage.record!(user: user, conversation: conversation, purpose: "chat", model: "claude-opus-5-5", usage: { input_tokens: 10, output_tokens: 5 })

      delete "/api/v1/coach/conversation", headers: headers

      expect(response).to have_http_status(:no_content)
      expect(Message.count).to eq(0)
      expect(Conversation.count).to eq(0)
      expect(CoachUsage.where(user: user).count).to eq(1)
    end
  end

  describe "proposals" do
    let!(:item) { create(:plan_item, user: user, title: "Run", kind: "workout") }
    let!(:proposal) { user.plan_change_proposals.create!(summary: "Walk", payload: [ { "action" => "update", "plan_item_id" => item.id, "fields" => { "title" => "Walk" } } ]) }

    it "applies the change only when accepted" do
      expect(item.reload.title).to eq("Run")
      post "/api/v1/coach/proposals/#{proposal.id}/accept", headers: headers
      expect(response).to have_http_status(:ok)
      expect(json["status"]).to eq("accepted")
      expect(item.reload.title).to eq("Walk")

      post "/api/v1/coach/proposals/#{proposal.id}/accept", headers: headers
      expect(response).to have_http_status(:conflict)
    end

    it "leaves the plan alone when rejected" do
      post "/api/v1/coach/proposals/#{proposal.id}/reject", headers: headers
      expect(json["status"]).to eq("rejected")
      expect(item.reload.title).to eq("Run")
    end

    it "is scoped to the owner" do
      post "/api/v1/coach/proposals/#{proposal.id}/accept", headers: auth_headers(create(:user))
      expect(response).to have_http_status(:not_found)
    end
  end

  describe "GET /coach/usage" do
    it "reports today's usage against the limits" do
      CoachUsage.record!(user: user, conversation: nil, purpose: "chat", model: "claude-opus-5-5", usage: { input_tokens: 1000, output_tokens: 100 })
      get "/api/v1/coach/usage", headers: headers
      expect(json).to include("tokens_today" => 1100, "plan" => "free", "messages_limit" => PlanLimits.for_plan("free").coach_messages_per_day)
      expect(json["cost_usd_today"]).to eq(0.006)
    end
  end

  describe "account setting" do
    it "lets the user opt out of check-ins" do
      patch "/api/v1/account", headers: headers, params: { user: { coach_checkins_enabled: false } }, as: :json
      expect(json["coach_checkins_enabled"]).to be(false)
    end
  end
end
