class CreateChallenges < ActiveRecord::Migration[8.1]
  def change
    create_table :challenges, id: :uuid do |t|
      t.references :user, type: :uuid, null: false, foreign_key: { on_delete: :cascade }, index: true
      t.string :key, null: false
      t.date :started_on, null: false
      t.integer :threshold # the daily water or step goal on the day it started, so changing it later moves nothing
      t.date :completed_on
      t.datetime :closed_at # completed, run out or stopped
      t.timestamps
      t.index :user_id, unique: true, where: "closed_at IS NULL", name: "index_challenges_one_active_per_user"
    end
  end
end
