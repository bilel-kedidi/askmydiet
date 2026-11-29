require "rails_helper"

RSpec.describe "config/queue.yml" do
  def workers(env = {})
    saved = ENV.to_h.slice("RAILS_MAX_THREADS", "COACH_REPLY_THREADS")
    %w[RAILS_MAX_THREADS COACH_REPLY_THREADS].each { |name| ENV[name] = env[name] }
    ActiveSupport::ConfigurationFile.parse(Rails.root.join("config/queue.yml")).fetch("production").fetch("workers")
  ensure
    %w[RAILS_MAX_THREADS COACH_REPLY_THREADS].each { |name| ENV[name] = saved[name] }
  end

  def queues = workers.flat_map { |w| Array(w["queues"]) }

  it "has a worker for the queue of every job, so none is left waiting forever" do
    Rails.application.eager_load!
    jobs = ApplicationJob.descendants + [ ActiveStorage::PurgeJob, ActiveStorage::AnalyzeJob, SolidQueue::RecurringJob ]
    recurring = YAML.load_file(Rails.root.join("config/recurring.yml")).fetch("production").values.filter_map { |task| task["queue"] }

    expect(queues).to include(*(jobs.map { |job| job.new.queue_name } + recurring).uniq)
  end

  it "gives the jobs a user is waiting on a worker of their own" do
    expect(workers.first["queues"]).to eq([ "coach_replies", "ai_requests" ])
    expect([ CoachReplyJob.new.queue_name, AiRequestJob.new.queue_name ]).to eq([ "coach_replies", "ai_requests" ])
    expect(Array(workers.last["queues"])).not_to include("coach_replies", "ai_requests")
  end

  it "never asks for more reply threads than the database pool allows" do
    expect(workers("RAILS_MAX_THREADS" => "5").first["threads"]).to eq(3)
    expect(workers("RAILS_MAX_THREADS" => "10").first["threads"]).to eq(8)
  end
end
