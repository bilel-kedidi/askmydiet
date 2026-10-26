class UserResource < ApplicationResource
  attributes :id, :email, :name, :time_zone, :unit_system, :locale, :coach_checkins_enabled
  attribute(:plan) { |u| u.effective_plan }
  attribute(:email_confirmed) { |u| u.email_confirmed? }
end
