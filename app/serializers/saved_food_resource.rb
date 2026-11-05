class SavedFoodResource < ApplicationResource
  attributes :id, :name, :serving, :calories
  decimals :protein_g, :carbs_g, :fat_g
end
