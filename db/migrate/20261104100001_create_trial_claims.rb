class CreateTrialClaims < ActiveRecord::Migration[8.1]
  def change
    # One row per physical device that has used the free trial. Deliberately not tied to the user (no foreign key):
    # deleting the account, or signing up again with another email, must not give the device a second trial.
    create_table :trial_claims, id: :uuid do |t|
      t.string :device_digest, null: false
      t.timestamps
    end
    add_index :trial_claims, :device_digest, unique: true
  end
end
