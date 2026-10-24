class CreateUsers < ActiveRecord::Migration[8.1]
  def change
    create_table :users, id: :uuid do |t|
      t.citext :email, null: false
      t.string :password_digest, null: false
      t.string :name
      t.string :time_zone, null: false, default: "UTC"
      t.string :unit_system, null: false, default: "metric"

      t.timestamps
    end
    add_index :users, :email, unique: true
  end
end
