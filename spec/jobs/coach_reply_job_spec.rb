require "rails_helper"

RSpec.describe CoachReplyJob do
  let(:user) { create(:user) }
  let(:conversation) { Conversation.current_for(user) }
  let!(:user_message) { conversation.messages.create!(role: "user", content: "I had pasta") }
  let!(:placeholder) { conversation.messages.create!(role: "assistant", content: "", status: "streaming") }

  def run(llm) = described_class.perform_now(conversation.id, user_message.id, placeholder.id, llm: llm)

  it "completes the placeholder with the reply, usage and tool actions" do
    llm = FakeLlm.new([ FakeLlm.text("Logging it."), FakeLlm.tool("log_meal", { name: "Pasta", calories: 700, meal_type: "dinner" }) ], [ FakeLlm.text("Done!") ])
    run(llm)

    placeholder.reload
    expect(placeholder).to have_attributes(status: "complete", content: "Logging it.\n\nDone!", kind: "chat", error_code: nil)
    expect(placeholder.tool_events.first).to include("name" => "log_meal", "summary" => "Logged dinner: Pasta (700 kcal)")
    expect(user.meal_logs.count).to eq(1)
    expect(CoachUsage.where(user: user).count).to eq(2)
    expect(conversation.messages.where(role: "assistant").count).to eq(1) # filled in, not duplicated
  end

  it "saves partial text and tool actions while the model is still working" do
    seen = []
    llm = FakeLlm.new([ FakeLlm.text("Part one. "), FakeLlm.tool("log_water", { amount_ml: 250 }) ], [ FakeLlm.text("Part two.") ])
    allow(llm).to receive(:stream).and_wrap_original do |m, **kw, &blk|
      seen << placeholder.reload.attributes.slice("status", "content", "tool_events") # state at the start of each model call
      m.call(**kw, &blk)
    end
    run(llm)

    expect(seen.first).to include("status" => "streaming", "content" => "")
    expect(seen.last["content"]).to eq("Part one. ")          # the first call's text was already saved
    expect(seen.last["tool_events"].first["summary"]).to eq("Logged water: 250 ml")
    expect(seen.last["status"]).to eq("streaming")
    expect(placeholder.reload.status).to eq("complete")
  end

  it "saves the whole reply when it streams in faster than the partial-save interval" do
    # Regression: the first chunk is saved at once; the rest arrives inside the throttle window. The final save used to be
    # skipped (the buffer string was mutated in place), leaving only the first word ("Je") in the database.
    llm = FakeLlm.new
    allow(llm).to receive(:stream) do |**_, &blk|
      [ "Je", " te propose", " une chorba", " légère." ].each { |chunk| blk.call(chunk) }
      Coach::LlmClient::Response.new(content: [ FakeLlm.text("Je te propose une chorba légère.") ], stop_reason: :end_turn, usage: FakeLlm::Usage.dup, model: "m")
    end
    run(llm)

    expect(placeholder.reload).to have_attributes(status: "complete", content: "Je te propose une chorba légère.")
  end

  it "marks the reply failed, without retrying, when the model errors" do
    llm = instance_double(Coach::LlmClient)
    allow(llm).to receive(:stream).and_raise(StandardError, "boom")

    expect { run(llm) }.not_to raise_error
    expect(placeholder.reload).to have_attributes(status: "failed", error_code: "coach_unavailable")
    expect(user.meal_logs.count).to eq(0)
  end

  it "does nothing if the reply is already complete (a duplicate delivery must not run the turn twice)" do
    placeholder.update!(status: "complete", content: "Already answered")
    llm = FakeLlm.new
    run(llm)
    expect(llm.calls).to be_empty
    expect(placeholder.reload.content).to eq("Already answered")
  end

  it "ignores deleted conversations quietly" do
    conversation.destroy!
    expect { described_class.perform_now(conversation.id, user_message.id, placeholder.id, llm: FakeLlm.new) }.not_to raise_error
  end

  it "keeps an in-flight placeholder out of the history sent to the model" do
    conversation.messages.create!(role: "user", content: "earlier", created_at: 2.hours.ago)
    conversation.messages.create!(role: "assistant", content: "earlier answer", created_at: 2.hours.ago + 1.minute)
    llm = FakeLlm.new([ FakeLlm.text("ok") ])
    run(llm)

    sent = llm.calls.first[:messages]
    expect(sent.map { |m| m[:content] }).to eq([ "earlier", "earlier answer", "I had pasta" ]) # no empty assistant turn
  end

  it "is limited to one reply at a time per conversation" do
    expect(described_class.concurrency_limit).to eq(1)
    expect(described_class.concurrency_key.call(conversation.id, user_message.id, placeholder.id)).to eq(conversation.id)
  end

  it "answers a crisis message without calling the model" do
    user_message.update!(content: "I want to die")
    llm = FakeLlm.new
    run(llm)
    expect(llm.calls).to be_empty
    expect(placeholder.reload).to have_attributes(status: "complete", kind: "safety", content: Coach::Texts.crisis_reply("en"))
  end
end
