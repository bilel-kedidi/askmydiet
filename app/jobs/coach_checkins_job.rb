class CoachCheckinsJob < ApplicationJob
  queue_as :default

  def perform(now = Time.current, checkins: Coach::Checkins.new(now: now))
    checkins.run
  end
end
