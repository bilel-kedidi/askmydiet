class CreateSessions < ActiveRecord::Migration[8.1]
  def change
    create_table :sessions, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.string :token_digest, null: false
      t.string :device_name
      t.string :ip_address
      t.datetime :last_used_at

      t.timestamps
    end
    add_index :sessions, :token_digest, unique: true
  end
end
