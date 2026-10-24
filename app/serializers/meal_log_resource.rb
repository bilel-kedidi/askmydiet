class MealLogResource < ApplicationResource
  attributes :id, :plan_item_id, :eaten_on, :meal_type, :name, :calories
  attribute(:logged_at) { |log| log.logged_at.iso8601 }
  decimals :protein_g, :carbs_g, :fat_g
end
