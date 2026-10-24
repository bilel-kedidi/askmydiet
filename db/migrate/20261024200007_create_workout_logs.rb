class CreateWorkoutLogs < ActiveRecord::Migration[8.1]
  def change
    create_table :workout_logs, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.references :plan_item, type: :uuid, foreign_key: { on_delete: :nullify }
      t.date :performed_on, null: false
      t.string :workout_type, null: false
      t.integer :duration_min
      t.string :status, null: false, default: "done"
      t.integer :calories_burned

      t.timestamps
    end
    add_index :workout_logs, [ :user_id, :performed_on ]
  end
end
