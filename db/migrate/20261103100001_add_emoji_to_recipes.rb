class AddEmojiToRecipes < ActiveRecord::Migration[8.1]
  def change
    add_column :recipes, :emoji, :string
  end
end
