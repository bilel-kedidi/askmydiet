class ProfileResource < ApplicationResource
  attributes :birth_date, :sex, :activity_level, :target_date, :daily_calorie_target
  decimals :height_cm, :start_weight_kg, :target_weight_kg
end
