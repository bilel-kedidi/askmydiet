class AddStatusToMessages < ActiveRecord::Migration[8.1]
  def change
    # Coach replies are produced by a background job: "streaming" while it runs (content grows), then "complete"
    # or "failed". Every other message is "complete".
    add_column :messages, :status, :string, null: false, default: "complete"
    add_column :messages, :error_code, :string
    add_index :messages, [ :conversation_id, :status ]
  end
end
