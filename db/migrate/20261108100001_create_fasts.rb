class CreateFasts < ActiveRecord::Migration[8.1]
  def change
    create_table :fasts, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.string :protocol, null: false
      t.integer :target_hours, null: false
      t.datetime :started_at, null: false
      t.datetime :ended_at

      t.timestamps
    end
    add_index :fasts, [ :user_id, :started_at ]
    # One running fast per user.
    add_index :fasts, :user_id, unique: true, where: "ended_at IS NULL", name: "index_fasts_one_active_per_user"
  end
end
