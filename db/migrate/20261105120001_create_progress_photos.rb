class CreateProgressPhotos < ActiveRecord::Migration[8.1]
  def change
    create_table :progress_photos, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.date :taken_on, null: false
      t.string :note

      t.timestamps
    end
    add_index :progress_photos, [ :user_id, :taken_on ]
  end
end
