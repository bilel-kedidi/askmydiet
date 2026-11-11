require "rails_helper"

RSpec.describe "Coach chats (new chat and history)", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  def chat_with(owner, text, at: Time.current)
    c = owner.conversations.create!
    c.messages.create!(role: "user", content: text, created_at: at)
    c.reload
  end

  it "requires authentication" do
    get "/api/v1/coach/conversations"
    expect(response).to have_http_status(:unauthorized)
    post "/api/v1/coach/conversations"
    expect(response).to have_http_status(:unauthorized)
  end

  describe "POST /coach/conversations" do
    it "starts an empty chat that becomes the current one" do
      old = chat_with(user, "old question")
      post "/api/v1/coach/conversations", headers: headers
      expect(response).to have_http_status(:created)
      expect(json["data"]).to eq([])
      expect(json["id"]).not_to eq(old.id)
      expect(Conversation.current_for(user).id).to eq(json["id"])
    end

    it "reuses the newest chat while it is still empty" do
      post "/api/v1/coach/conversations", headers: headers
      first = json["id"]
      expect { post "/api/v1/coach/conversations", headers: headers }.not_to change(Conversation, :count)
      expect(json["id"]).to eq(first)
    end
  end

  describe "GET /coach/conversations" do
    it "lists chats that have messages, newest first, named after the first message, flagging the current one" do
      older = chat_with(user, "How much protein do I need for a long first question that goes on and on and on and on and on?", at: 2.days.ago)
      newer = chat_with(user, "Dinner ideas?", at: 1.hour.ago)
      user.conversations.create! # empty: not listed

      get "/api/v1/coach/conversations", headers: headers
      expect(json["data"].map { |c| c["id"] }).to eq([ newer.id, older.id ])
      expect(json["data"].first).to include("title" => "Dinner ideas?")
      expect(json["data"].last["title"].length).to be <= Conversation::TITLE_LENGTH
    end

    it "never shows another user's chats" do
      chat_with(create(:user), "secret")
      get "/api/v1/coach/conversations", headers: headers
      expect(json["data"]).to eq([])
    end
  end

  describe "opening and writing to a specific chat" do
    it "shows an older chat's messages, not the current one's" do
      old = chat_with(user, "old question", at: 2.days.ago)
      chat_with(user, "new question")
      get "/api/v1/coach/conversation", params: { conversation_id: old.id }, headers: headers
      expect(json["id"]).to eq(old.id)
      expect(json["data"].map { |m| m["content"] }).to eq([ "old question" ])
    end

    it "is not found for someone else's chat" do
      other = chat_with(create(:user), "secret")
      get "/api/v1/coach/conversation", params: { conversation_id: other.id }, headers: headers
      expect(response).to have_http_status(:not_found)
    end

    it "posts a message into the chosen chat and names an untitled one" do
      old = chat_with(user, "old question", at: 2.days.ago)
      current = chat_with(user, "current question")
      allow(Coach::LlmClient).to receive(:new).and_return(FakeLlm.new)
      post "/api/v1/coach/conversation/messages", params: { message: "follow up", conversation_id: old.id }, headers: headers, as: :json
      expect(response).to have_http_status(:accepted)
      expect(old.messages.pluck(:content)).to include("follow up")
      expect(current.messages.pluck(:content)).not_to include("follow up")
    end

    it "titles a new chat from its first message" do
      post "/api/v1/coach/conversations", headers: headers
      id = json["id"]
      post "/api/v1/coach/conversation/messages", params: { message: "Plan my week", conversation_id: id }, headers: headers, as: :json
      expect(Conversation.find(id).title).to eq("Plan my week")
    end
  end

  describe "DELETE /coach/conversations/:id" do
    it "deletes one chat and its messages, leaving the others" do
      keep = chat_with(user, "keep")
      drop = chat_with(user, "drop", at: 1.day.ago)
      expect { delete "/api/v1/coach/conversations/#{drop.id}", headers: headers }.to change(Message, :count).by(-1)
      expect(response).to have_http_status(:no_content)
      expect(Conversation.exists?(keep.id)).to be(true)
    end

    it "cannot delete someone else's chat" do
      other = chat_with(create(:user), "secret")
      delete "/api/v1/coach/conversations/#{other.id}", headers: headers
      expect(response).to have_http_status(:not_found)
      expect(Conversation.exists?(other.id)).to be(true)
    end
  end
end
