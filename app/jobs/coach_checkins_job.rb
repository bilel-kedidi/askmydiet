# Runs every 15 minutes (config/recurring.yml). Only finds who is due: each check-in is written by its own job, so one
# slow model call or failed push doesn't hold up or stop the others.
class CoachCheckinsJob < ApplicationJob
  queue_as :default

  def perform(now = Time.current, checkins: Coach::Checkins.new(now: now))
    checkins.run { |user, kind| CoachCheckinJob.perform_later(user.id, kind, now) }
  end
end
