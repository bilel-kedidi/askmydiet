class CreateMealLogs < ActiveRecord::Migration[8.1]
  def change
    create_table :meal_logs, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.references :plan_item, type: :uuid, foreign_key: { on_delete: :nullify }
      t.date :eaten_on, null: false
      t.string :meal_type, null: false
      t.string :name, null: false
      t.integer :calories, null: false
      t.decimal :protein_g, precision: 6, scale: 1
      t.decimal :carbs_g, precision: 6, scale: 1
      t.decimal :fat_g, precision: 6, scale: 1
      t.datetime :logged_at, null: false

      t.timestamps
    end
    add_index :meal_logs, [ :user_id, :eaten_on ]
  end
end
