class SavedFoodResource < ApplicationResource
  attributes :id, :name, :serving, :calories, :expires_on
  decimals :protein_g, :carbs_g, :fat_g, :portions_left
end
