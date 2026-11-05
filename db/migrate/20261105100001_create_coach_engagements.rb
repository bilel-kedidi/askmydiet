class CreateCoachEngagements < ActiveRecord::Migration[8.1]
  def up
    # What each client costs the nutritionist per month; billed for every client linked at any point in that month.
    add_column :nutritionists, :client_fee_cents, :integer, null: false, default: 0

    # One row per period a user was linked to a nutritionist. coach_links is only the live state and is deleted on
    # unlink, so this is the durable record the monthly invoice is built from. The user's email and name are copied in
    # so the line item survives the account being deleted.
    create_table :coach_engagements, id: :uuid do |t|
      t.references :nutritionist, type: :uuid, null: false, foreign_key: true
      t.references :user, type: :uuid, foreign_key: { on_delete: :nullify }
      t.string :user_email, null: false
      t.string :user_name
      t.datetime :started_at, null: false
      t.datetime :ended_at
      t.string :ended_by

      t.timestamps
    end
    add_index :coach_engagements, [ :nutritionist_id, :started_at ]

    execute <<~SQL.squish
      INSERT INTO coach_engagements (id, nutritionist_id, user_id, user_email, user_name, started_at, created_at, updated_at)
      SELECT gen_random_uuid(), l.nutritionist_id, l.user_id, u.email, u.name, l.created_at, now(), now()
      FROM coach_links l JOIN users u ON u.id = l.user_id
    SQL
  end

  def down
    drop_table :coach_engagements
    remove_column :nutritionists, :client_fee_cents
  end
end
