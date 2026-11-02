class CreateNutritionists < ActiveRecord::Migration[8.1]
  def change
    create_table :nutritionists, id: :uuid do |t|
      t.citext :email, null: false
      t.string :password_digest, null: false
      t.string :name, null: false
      t.string :plan, null: false, default: "starter"
      t.datetime :plan_expires_at

      t.timestamps
    end
    add_index :nutritionists, :email, unique: true

    create_table :coach_invites, id: :uuid do |t|
      t.references :nutritionist, type: :uuid, null: false, foreign_key: true
      t.string :token, null: false
      t.string :label
      t.datetime :expires_at, null: false
      t.datetime :redeemed_at

      t.timestamps
    end
    add_index :coach_invites, :token, unique: true

    # One nutritionist per user at a time; the row existing is what grants the sponsored premium access.
    create_table :coach_links, id: :uuid do |t|
      t.references :nutritionist, type: :uuid, null: false, foreign_key: true
      t.references :user, type: :uuid, null: false, foreign_key: true, index: { unique: true }

      t.timestamps
    end

    create_table :waist_measurements, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.date :measured_on, null: false
      t.decimal :waist_cm, precision: 4, scale: 1, null: false

      t.timestamps
    end
    add_index :waist_measurements, [ :user_id, :measured_on ], unique: true
  end
end
