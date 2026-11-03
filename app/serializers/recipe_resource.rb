class RecipeResource < ApplicationResource
  attributes :id, :title, :emoji, :servings, :calories_per_serving, :protein_g_per_serving, :ingredients, :steps
  attribute(:created_at) { |r| r.created_at.iso8601 }
end
