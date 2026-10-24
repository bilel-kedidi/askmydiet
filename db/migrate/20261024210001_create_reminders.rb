class CreateReminders < ActiveRecord::Migration[8.1]
  def change
    create_table :reminders, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: true
      t.string :kind, null: false
      t.string :title
      t.time :local_time, null: false
      t.integer :days_of_week, array: true, null: false, default: [ 0, 1, 2, 3, 4, 5, 6 ]
      t.boolean :enabled, null: false, default: true
      t.date :last_sent_on

      t.timestamps
    end
    add_index :reminders, [ :enabled, :local_time ]
  end
end
