class CreateCoachTables < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :coach_checkins_enabled, :boolean, null: false, default: true
    add_column :users, :coach_safety_until, :datetime

    create_table :conversations, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.string :title
      t.text :summary
      t.datetime :summarized_through_at
      t.datetime :last_message_at

      t.timestamps
    end

    create_table :messages, id: :uuid do |t|
      t.references :conversation, type: :uuid, null: false, foreign_key: true
      t.string :role, null: false
      t.string :kind, null: false, default: "chat"
      t.text :content, null: false
      t.jsonb :tool_events, null: false, default: []

      t.timestamps
    end
    add_index :messages, [ :conversation_id, :created_at ]

    create_table :plan_change_proposals, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.references :message, type: :uuid, foreign_key: { on_delete: :nullify }
      t.string :summary, null: false
      t.jsonb :payload, null: false, default: []
      t.string :status, null: false, default: "pending"
      t.datetime :decided_at

      t.timestamps
    end

    create_table :coach_usages, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.references :conversation, type: :uuid, foreign_key: { on_delete: :nullify }
      t.string :purpose, null: false
      t.string :model, null: false
      t.integer :input_tokens, null: false, default: 0
      t.integer :output_tokens, null: false, default: 0
      t.integer :cache_read_tokens, null: false, default: 0
      t.integer :cache_creation_tokens, null: false, default: 0
      t.bigint :cost_micros, null: false, default: 0

      t.datetime :created_at, null: false
    end
    add_index :coach_usages, [ :user_id, :created_at ]

    create_table :coach_checkins, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.references :message, type: :uuid, foreign_key: { on_delete: :nullify }
      t.string :kind, null: false
      t.date :local_date, null: false

      t.timestamps
    end
    add_index :coach_checkins, [ :user_id, :kind, :local_date ], unique: true
  end
end
