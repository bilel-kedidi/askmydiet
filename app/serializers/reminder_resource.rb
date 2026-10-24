class ReminderResource < ApplicationResource
  attributes :id, :kind, :title, :days_of_week, :enabled
  attribute(:local_time) { |r| r.local_time.strftime("%H:%M") }
end
