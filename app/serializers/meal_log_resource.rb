class MealLogResource < ApplicationResource
  attributes :id, :plan_item_id, :eaten_on, :meal_type, :name, :calories
  attributes :calorie_source, :estimate_details, :saved_food_id
  attribute(:has_photo) { |m| m.photo.attached? }
  attribute(:photo_path) { |m| m.photo.attached? ? "/api/v1/meal_logs/#{m.id}/photo" : nil }
  attribute(:logged_at) { |log| log.logged_at.iso8601 }
  decimals :protein_g, :carbs_g, :fat_g, :portions
end
