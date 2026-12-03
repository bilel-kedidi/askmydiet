require "rails_helper"

RSpec.describe HealthSync do
  # Threads need their own connections and must see committed rows, so no wrapping transaction here.
  self.use_transactional_tests = false

  let!(:user) { create(:user, health_source: "apple_health", health_connected_at: Time.current) }

  after { user.destroy! }

  it "handles two concurrent syncs of the same day without a unique violation" do
    day = Date.current.iso8601
    # Widens the gap between "not found" and "insert" so that unserialized syncs reliably collide.
    allow_any_instance_of(DailyActivity).to receive(:assign_attributes).and_wrap_original do |original, *args|
      sleep 0.2
      original.call(*args)
    end

    results = 2.times.map do
      Thread.new do
        ActiveRecord::Base.connection_pool.with_connection do
          described_class.new(User.find(user.id)).call(activity: [ { date: day, steps: 1000 } ])
        end
      end
    end.map(&:value)

    expect(results.map { |r| r.activity.created }.sum).to eq(1)
    expect(results.map { |r| r.activity.skipped }.sum).to eq(1)
    expect(user.daily_activities.count).to eq(1)
  end
end
