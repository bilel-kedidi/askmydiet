class CreateAiRequests < ActiveRecord::Migration[8.1]
  def change
    create_table :ai_requests, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: { on_delete: :cascade }, index: false
      t.string :kind, null: false
      t.string :status, null: false, default: "pending"
      t.jsonb :input, null: false, default: {} # emptied once answered
      t.jsonb :result
      t.jsonb :error
      t.timestamps
      t.index %i[user_id kind status]
      t.index :created_at # old rows are purged daily
    end
  end
end
