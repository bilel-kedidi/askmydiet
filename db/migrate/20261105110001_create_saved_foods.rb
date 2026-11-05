class CreateSavedFoods < ActiveRecord::Migration[8.1]
  def change
    create_table :saved_foods, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.string :name, null: false
      t.string :serving
      t.integer :calories, null: false
      t.decimal :protein_g, precision: 6, scale: 1
      t.decimal :carbs_g, precision: 6, scale: 1
      t.decimal :fat_g, precision: 6, scale: 1

      t.timestamps
    end
    add_index :saved_foods, [ :user_id, :name ]
  end
end
