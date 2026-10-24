class UserResource < ApplicationResource
  attributes :id, :email, :name, :time_zone, :unit_system, :coach_checkins_enabled
  attribute(:email_confirmed) { |u| u.email_confirmed? }
end
