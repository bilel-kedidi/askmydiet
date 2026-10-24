class PlanItemResource < ApplicationResource
  attributes :id, :kind, :title, :category, :days_of_week, :target_calories, :target_duration_min, :active
  attribute(:time_of_day) { |item| item.time_of_day&.strftime("%H:%M") }
end
