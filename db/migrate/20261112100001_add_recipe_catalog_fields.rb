class AddRecipeCatalogFields < ActiveRecord::Migration[8.1]
  def change
    add_column :profiles, :recipe_preferences, :jsonb, null: false, default: {}
    add_column :recipes, :source, :string, null: false, default: "coach"
    add_column :recipes, :minutes, :integer
    add_column :recipes, :meal_type, :string
    add_index :recipes, %i[user_id source created_at]
  end
end
