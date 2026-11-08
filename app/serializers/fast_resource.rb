class FastResource < ApplicationResource
  attributes :id, :protocol, :target_hours, :started_at, :ended_at
  attribute(:goal_at) { |fast| fast.goal_at }
  attribute(:elapsed_seconds) { |fast| fast.elapsed_seconds }
  attribute(:completed) { |fast| fast.completed? }
end
