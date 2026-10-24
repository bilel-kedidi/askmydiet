class CreatePlanItems < ActiveRecord::Migration[8.1]
  def change
    create_table :plan_items, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.string :kind, null: false
      t.string :title, null: false
      t.string :category
      t.time :time_of_day
      t.integer :days_of_week, array: true, null: false, default: [ 0, 1, 2, 3, 4, 5, 6 ]
      t.integer :target_calories
      t.integer :target_duration_min
      t.boolean :active, null: false, default: true

      t.timestamps
    end
    add_index :plan_items, [ :user_id, :active ]
  end
end
