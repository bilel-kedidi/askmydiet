class RecipeResource < ApplicationResource
  attributes :id, :title, :emoji, :servings, :calories_per_serving, :protein_g_per_serving, :ingredients, :steps, :source, :minutes, :meal_type
  attribute(:photo_path) { |r| r.photo.attached? ? "/api/v1/recipes/#{r.id}/photo" : nil }
  attribute(:created_at) { |r| r.created_at.iso8601 }
end
