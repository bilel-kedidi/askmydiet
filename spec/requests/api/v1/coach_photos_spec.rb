require "rails_helper"

RSpec.describe "Coach photo messages", type: :request do
  let(:user) { create(:user) }
  let(:headers) { auth_headers(user) }

  def send_photo(text: nil, as_user: headers, upload: png_upload)
    post "/api/v1/coach/conversation/messages", params: { message: text, photo: upload }.compact, headers: as_user
  end

  it "saves a message with a picture and exposes an authenticated photo path" do
    send_photo(text: "Is this lunch ok?")

    expect(response).to have_http_status(:accepted)
    message = json["message"]
    expect(message).to include("content" => "Is this lunch ok?", "photo_path" => "/api/v1/coach/messages/#{message['id']}/photo")
    expect(Message.find(message["id"]).photo).to be_attached
  end

  it "accepts a picture without any text" do
    send_photo

    expect(response).to have_http_status(:accepted)
    expect(json["message"]["content"]).to eq("📷")
  end

  it "rejects a message with neither text nor picture" do
    post "/api/v1/coach/conversation/messages", params: { message: " " }, headers: headers
    expect(response).to have_http_status(:unprocessable_content)
  end

  it "rejects files that are not images" do
    send_photo(text: "look", upload: png_upload(bytes: "not an image", type: "image/png", name: "x.png"))

    expect(response).to have_http_status(:unprocessable_content)
    expect(json["error"]["code"]).to eq("invalid_photo")
    expect(Message.count).to eq(0)
  end

  it "sends the picture to the model for this turn" do
    llm = FakeLlm.new([ FakeLlm.text("Looks balanced.") ])
    allow(Coach::LlmClient).to receive(:new).and_return(llm)
    perform_enqueued_jobs { send_photo(text: "Is this lunch ok?") }

    blocks = llm.calls.first[:messages].last[:content]
    expect(blocks.map { |b| b[:type] }).to eq(%w[image text])
    expect(blocks.first[:source]).to include(type: "base64", media_type: "image/png")
    expect(blocks.last[:text]).to eq("Is this lunch ok?")
  end

  it "only notes earlier pictures as text in the history" do
    conversation = Conversation.current_for(user)
    old = conversation.messages.new(role: "user", content: "my breakfast", created_at: 1.hour.ago)
    old.photo.attach(io: StringIO.new(ImageHelpers::PNG), filename: "a.png", content_type: "image/png", identify: false)
    old.save!
    conversation.messages.create!(role: "assistant", content: "Nice.", created_at: 59.minutes.ago)
    llm = FakeLlm.new([ FakeLlm.text("ok") ])
    allow(Coach::LlmClient).to receive(:new).and_return(llm)

    perform_enqueued_jobs { post "/api/v1/coach/conversation/messages", params: { message: "and now?" }, headers: headers, as: :json }

    sent = llm.calls.first[:messages]
    expect(sent.first[:content]).to eq("[The user attached a photo] my breakfast")
    expect(sent.last[:content]).to eq("and now?")
  end

  describe "GET /coach/messages/:id/photo" do
    it "returns the image to its owner only" do
      send_photo(text: "hi")
      id = json["message"]["id"]

      get "/api/v1/coach/messages/#{id}/photo", headers: headers
      expect(response).to have_http_status(:ok)
      expect(response.media_type).to eq("image/png")

      get "/api/v1/coach/messages/#{id}/photo", headers: auth_headers(create(:user))
      expect(response).to have_http_status(:not_found)
    end

    it "is 404 for messages without a picture" do
      post "/api/v1/coach/conversation/messages", params: { message: "hi" }, headers: headers, as: :json
      get "/api/v1/coach/messages/#{json['message']['id']}/photo", headers: headers
      expect(response).to have_http_status(:not_found)
    end
  end
end
