class CreateDevices < ActiveRecord::Migration[8.1]
  def change
    create_table :devices, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.string :expo_push_token, null: false
      t.string :platform

      t.timestamps
    end
    add_index :devices, :expo_push_token, unique: true
  end
end
