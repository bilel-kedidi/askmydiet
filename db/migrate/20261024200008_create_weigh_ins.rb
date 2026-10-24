class CreateWeighIns < ActiveRecord::Migration[8.1]
  def change
    create_table :weigh_ins, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.date :measured_on, null: false
      t.decimal :weight_kg, precision: 5, scale: 1, null: false
      t.text :note

      t.timestamps
    end
    add_index :weigh_ins, [ :user_id, :measured_on ], unique: true
  end
end
