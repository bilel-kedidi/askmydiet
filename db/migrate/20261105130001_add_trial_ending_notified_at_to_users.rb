class AddTrialEndingNotifiedAtToUsers < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :trial_ending_notified_at, :datetime
  end
end
