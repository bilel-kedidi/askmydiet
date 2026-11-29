require "rails_helper"

RSpec.describe CoachCheckinsJob do
  include ActiveSupport::Testing::TimeHelpers

  let(:user) { create(:user, time_zone: "Europe/Paris") }
  let(:sunday_6pm) { Time.utc(2026, 10, 25, 17, 5) }
  let(:notifier) { instance_double(PushNotifier, notify: 1) }

  before { create(:device, user: user) }

  def deliver(now: sunday_6pm, kind: "weekly")
    CoachCheckinJob.perform_now(user.id, kind, now, checkins: Coach::Checkins.new(llm: FakeLlm.new, notifier: notifier, now: now))
  end

  it "queues one job for each due check-in without writing it itself" do
    expect { described_class.perform_now(sunday_6pm) }.to have_enqueued_job(CoachCheckinJob).with(user.id, "weekly", sunday_6pm).on_queue("checkins")
    expect(user.coach_checkins).to be_empty
  end

  it "queues nothing at an hour when no check-in goes out" do
    expect { described_class.perform_now(sunday_6pm + 1.hour) }.not_to have_enqueued_job(CoachCheckinJob)
  end

  it "sends once even when the job is queued twice" do
    travel_to(sunday_6pm + 1.minute) { 2.times { deliver } }

    expect(user.coach_checkins.pluck(:kind)).to eq([ "weekly" ])
    expect(notifier).to have_received(:notify).once
  end

  it "drops a check-in that waited too long, or whose user has since opted out or entered wellbeing mode" do
    travel_to(sunday_6pm + 4.hours) { deliver }
    travel_to(sunday_6pm + 1.minute) do
      user.update!(coach_checkins_enabled: false)
      deliver
      user.update!(coach_checkins_enabled: true)
      user.enter_coach_safety_mode!
      deliver
    end

    expect(notifier).not_to have_received(:notify)
  end
end
