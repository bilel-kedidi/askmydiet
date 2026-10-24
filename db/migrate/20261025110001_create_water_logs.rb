class CreateWaterLogs < ActiveRecord::Migration[8.1]
  def change
    add_column :profiles, :daily_water_target_ml, :integer

    create_table :water_logs, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.date :logged_on, null: false
      t.integer :amount_ml, null: false
      t.datetime :logged_at, null: false

      t.timestamps
    end
    add_index :water_logs, [ :user_id, :logged_on ]
  end
end
