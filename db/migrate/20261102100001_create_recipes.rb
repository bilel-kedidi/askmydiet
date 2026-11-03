class CreateRecipes < ActiveRecord::Migration[8.1]
  def change
    create_table :recipes, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.references :message, type: :uuid, foreign_key: { on_delete: :nullify }
      t.string :title, null: false
      t.integer :servings, null: false, default: 1
      t.integer :calories_per_serving
      t.integer :protein_g_per_serving
      t.jsonb :ingredients, null: false, default: []
      t.jsonb :steps, null: false, default: []

      t.timestamps
    end
    add_index :recipes, [ :user_id, :created_at ]
  end
end
