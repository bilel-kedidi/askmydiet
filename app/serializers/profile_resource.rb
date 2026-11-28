class ProfileResource < ApplicationResource
  attributes :goal_type, :birth_date, :sex, :activity_level, :target_date, :daily_calorie_target, :daily_water_target_ml, :daily_step_target
  attribute(:water_target_ml) { |p| p.water_target_ml }
  decimals :height_cm, :start_weight_kg, :target_weight_kg
end
