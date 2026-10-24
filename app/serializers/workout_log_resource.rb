class WorkoutLogResource < ApplicationResource
  attributes :id, :plan_item_id, :performed_on, :workout_type, :duration_min, :status, :calories_burned
end
