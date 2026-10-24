class AddHealthSync < ActiveRecord::Migration[8.1]
  def change
    # Where a record came from, so synced data can be deduplicated, protected from overwriting manual entries, and
    # deleted on disconnect.
    add_column :weigh_ins, :source, :string, null: false, default: "manual"
    add_column :weigh_ins, :external_id, :string
    add_column :weigh_ins, :measured_at, :datetime
    add_column :weigh_ins, :exported_at, :datetime
    add_index :weigh_ins, [ :user_id, :source, :external_id ], unique: true, where: "external_id IS NOT NULL", name: "index_weigh_ins_on_source_external_id"

    add_column :workout_logs, :source, :string, null: false, default: "manual"
    add_column :workout_logs, :external_id, :string
    add_column :workout_logs, :started_at, :datetime
    add_index :workout_logs, [ :user_id, :source, :external_id ], unique: true, where: "external_id IS NOT NULL", name: "index_workout_logs_on_source_external_id"

    create_table :daily_activities, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.date :date, null: false
      t.integer :steps, null: false, default: 0
      t.integer :active_kcal
      t.string :source, null: false

      t.timestamps
    end
    add_index :daily_activities, [ :user_id, :date ], unique: true

    add_column :users, :health_source, :string
    add_column :users, :health_connected_at, :datetime
    add_column :users, :health_last_synced_at, :datetime
    add_column :users, :share_activity_with_coach, :boolean, null: false, default: false
    add_column :users, :health_nudge_dismissed_at, :datetime
  end
end
