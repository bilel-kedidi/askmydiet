class CreateProfiles < ActiveRecord::Migration[8.1]
  def change
    create_table :profiles, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true, index: { unique: true }
      t.date :birth_date
      t.string :sex
      t.decimal :height_cm, precision: 5, scale: 1
      t.string :activity_level
      t.decimal :start_weight_kg, precision: 5, scale: 1
      t.decimal :target_weight_kg, precision: 5, scale: 1
      t.date :target_date
      t.integer :daily_calorie_target

      t.timestamps
    end
  end
end
