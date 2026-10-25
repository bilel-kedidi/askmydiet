require "rails_helper"

RSpec.describe Coach::Summarizer do
  let(:user) { create(:user) }
  let(:conversation) { Conversation.current_for(user) }

  it "folds all but the most recent messages into the summary" do
    msgs = 20.times.map { |i| conversation.messages.create!(role: i.even? ? "user" : "assistant", content: "m#{i}", created_at: Time.utc(2026, 10, 1, 0, i)) }
    llm = FakeLlm.new([ FakeLlm.text("They are training for a 10k.") ])

    described_class.new(conversation, llm: llm).call

    conversation.reload
    expect(conversation.summary).to eq("They are training for a 10k.")
    expect(conversation.summarized_through_at).to eq(msgs[7].created_at) # 20 - KEEP_RECENT(12) = first 8 folded
    expect(llm.calls.first[:messages].first[:content]).to include("m0").and include("m7").and(satisfy { |c| !c.include?("m8") })
    expect(CoachUsage.last.purpose).to eq("summary")
  end

  it "ignores empty or failed placeholder replies" do
    20.times { |i| conversation.messages.create!(role: i.even? ? "user" : "assistant", content: "m#{i}", created_at: Time.utc(2026, 10, 1, 0, i)) }
    conversation.messages.create!(role: "assistant", content: "", status: "failed", created_at: Time.utc(2026, 10, 1, 1, 0))
    llm = FakeLlm.new([ FakeLlm.text("Summary.") ])

    described_class.new(conversation, llm: llm).call

    expect(llm.calls.first[:messages].first[:content]).not_to match(/Coach: \n/) # no empty Coach turn in the transcript
  end

  it "does nothing when there is little to fold" do
    3.times { conversation.messages.create!(role: "user", content: "x") }
    llm = FakeLlm.new
    described_class.new(conversation, llm: llm).call
    expect(llm.calls).to be_empty
  end
end
