require "rails_helper"

RSpec.describe CoachCostReport do
  let(:now) { Time.utc(2026, 10, 25, 12, 0) }
  let(:free_users) { create_list(:user, 2) }
  let(:premium_user) { create(:user).tap { |u| u.apply_entitlement!(plan: "premium") } }

  def usage(user, purpose:, model:, at: now - 1.day, input: 1000, output: 100)
    CoachUsage.record!(user: user, conversation: nil, purpose: purpose, model: model, usage: { input_tokens: input, output_tokens: output }).tap { |u| u.update_column(:created_at, at) }
  end

  def report(**o) = described_class.new(days: 30, now: now, **o).call

  before do
    # free: haiku chat, $0.0001*1000 + 0.0005*100... see CoachUsage::PRICES (USD per million tokens)
    usage(free_users[0], purpose: "chat", model: "claude-haiku-5-5")
    usage(free_users[0], purpose: "chat", model: "claude-haiku-5-5", at: now - 2.days)
    usage(free_users[1], purpose: "meal_estimate", model: "claude-haiku-5-5", input: 2000, output: 300)
    usage(premium_user, purpose: "chat", model: "claude-opus-5-5", input: 5000, output: 400)
  end

  it "separates cost by the plan recorded on each call" do
    r = report
    expect(r[:plans].keys).to eq(%w[free premium])
    expect(r[:plans]["free"]).to include(users: 2, calls: 3)
    expect(r[:plans]["premium"]).to include(users: 1, calls: 1)
  end

  it "computes totals from the measured cost" do
    free_micros = CoachUsage.where(plan: "free").sum(:cost_micros)
    premium_micros = CoachUsage.where(plan: "premium").sum(:cost_micros)
    r = report
    expect(r[:plans]["free"][:total_usd]).to be_within(1e-9).of(free_micros / 1_000_000.0)
    expect(r[:plans]["premium"][:total_usd]).to be_within(1e-9).of(premium_micros / 1_000_000.0)
    expect(r[:plans]["premium"][:total_usd]).to be > r[:plans]["free"][:total_usd] # Opus costs more per call than Haiku
  end

  it "reports per-user averages, the worst user, and a 30-day projection" do
    free = report[:plans]["free"]
    expect(free[:avg_usd_per_user]).to be_within(1e-9).of(free[:total_usd] / 2)
    expect(free[:max_usd_per_user]).to be >= free[:avg_usd_per_user]
    expect(free[:projected_usd_per_user_30d]).to be_within(1e-9).of(free[:avg_usd_per_user]) # 30-day window
    expect(described_class.new(days: 15, now: now).call[:plans]["free"][:projected_usd_per_user_30d]).to be_within(1e-9).of(free[:avg_usd_per_user] * 2)
  end

  it "reports how much input came from the prompt cache" do
    usage(premium_user, purpose: "chat", model: "claude-opus-5-5", input: 500, output: 50)
    CoachUsage.where(user: premium_user).last.update_columns(cache_read_tokens: 1500, cache_creation_tokens: 0)

    premium = report[:plans]["premium"]
    expect(premium[:cache_read_tokens]).to eq(1500)
    expect(premium[:cache_hit_rate]).to be_within(0.001).of(1500.0 / (5000 + 500 + 1500))
    expect(report[:plans]["free"][:cache_hit_rate]).to eq(0.0)
    expect(described_class.new(days: 30, now: now).to_text).to include("prompt cache hit rate: 21% of input tokens")
  end

  it "breaks cost down by purpose and by model, biggest first" do
    r = report
    expect(r[:by_purpose].keys).to match_array(%w[chat meal_estimate])
    expect(r[:by_model].keys.first).to eq("claude-opus-5-5")
    expect(r[:by_model]["claude-haiku-5-5"][:calls]).to eq(3)
  end

  it "ignores usage outside the window and files old rows without a plan as unknown" do
    usage(free_users[0], purpose: "chat", model: "claude-haiku-5-5", at: now - 90.days)
    old = usage(free_users[1], purpose: "chat", model: "claude-opus-5-5")
    old.update_column(:plan, nil)

    r = report
    expect(r[:plans]["free"][:calls]).to eq(3)
    expect(r[:plans]["unknown"]).to include(calls: 1, users: 1)
  end

  it "models the economics from an assumed price and store fee" do
    e = report(price_monthly: 10, store_fee: 0.2)[:economics]
    expect(e[:net_per_subscriber_monthly]).to eq(8.0)
    expect(e[:premium_margin_monthly]).to be < 8.0
    expect(e[:free_users_per_subscriber]).to be > 100 # Haiku-priced free users cost fractions of a cent here
  end

  it "prints a readable text report and handles an empty period" do
    text = described_class.new(days: 30, now: now).to_text
    expect(text).to include("FREE: 2 users", "PREMIUM: 1 users", "By purpose:", "By model:", "free users one subscriber can carry")
    expect(described_class.new(days: 30, now: now + 365.days).to_text).to include("No usage recorded")
  end

  it "runs as a rake task" do
    require "rake"
    Rails.application.load_tasks unless Rake::Task.task_defined?("coach:cost_report")
    Rake::Task["coach:cost_report"].reenable
    expect { Rake::Task["coach:cost_report"].invoke("3650") }.to output(/AI cost report: last 3650 days/).to_stdout
  end
end
