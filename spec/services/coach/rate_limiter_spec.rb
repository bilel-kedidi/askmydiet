require "rails_helper"

RSpec.describe Coach::RateLimiter do
  let(:user) { create(:user, time_zone: "Europe/Paris") }
  let(:conversation) { Conversation.current_for(user) }
  let(:now) { Time.utc(2026, 10, 24, 12, 0) }

  def messages(n, at:) = n.times { conversation.messages.create!(role: "user", content: "hi", created_at: at) }

  it "allows normal use" do
    messages(2, at: now - 1.hour)
    expect { described_class.new(user, now: now).check! }.not_to raise_error
  end

  it "limits bursts" do
    messages(described_class::BURST, at: now - 10.seconds)
    expect { described_class.new(user, now: now).check! }.to raise_error(Coach::RateLimited) { |e| expect(e.reason).to eq("burst") }
  end

  it "limits daily messages in the user's local day" do
    messages(described_class::DAILY_MESSAGES, at: now - 3.hours)
    expect { described_class.new(user, now: now).check! }.to raise_error(Coach::RateLimited) { |e| expect([ e.reason, e.retry_after ]).to eq([ "daily_messages", 10 * 3600 ]) }
  end

  it "does not count yesterday's messages" do
    messages(described_class::DAILY_MESSAGES, at: now - 20.hours)
    expect { described_class.new(user, now: now).check! }.not_to raise_error
  end

  it "limits daily spend" do
    CoachUsage.record!(user: user, conversation: conversation, purpose: "chat", model: "claude-opus-5-5",
                       usage: { input_tokens: 100_000, output_tokens: 60_000 }) # $0.40 + $1.20
    CoachUsage.where(user: user).update_all(created_at: now - 1.hour)
    expect { described_class.new(user, now: now).check! }.to raise_error(Coach::RateLimited) { |e| expect(e.reason).to eq("daily_budget") }
  end

  describe "#coach_model" do
    before { user.update!(plan: "premium") }

    it "uses the full model up to the daily threshold, then the cheaper fallback" do
      messages(15, at: now - 1.hour)
      expect(described_class.new(user, now: now).coach_model).to eq("claude-sonnet-5-5")

      messages(1, at: now - 30.minutes)
      expect(described_class.new(user, now: now).coach_model).to eq("claude-haiku-5-5")
    end

    it "resets with the user's local day" do
      messages(20, at: now - 20.hours)
      expect(described_class.new(user, now: now).coach_model).to eq("claude-sonnet-5-5")
    end
  end
end
