class AddTrialConvertedAtToUsers < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :trial_converted_at, :datetime
  end
end
