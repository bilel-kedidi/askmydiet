# Writes and sends one check-in (picked by CoachCheckinsJob).
class CoachCheckinJob < ApplicationJob
  queue_as :checkins

  # Leaves a thread of the general worker (config/queue.yml) free for reminders and other jobs.
  limits_concurrency to: 2, key: -> { "all" }, duration: 5.minutes

  # After a long backlog a "this morning" message would arrive at the wrong time of day.
  EXPIRES_AFTER = 3.hours

  def perform(user_id, kind, picked_at, checkins: Coach::Checkins.new(now: picked_at))
    return if picked_at < EXPIRES_AFTER.ago

    checkins.send_one(user_id, kind)
  end
end
