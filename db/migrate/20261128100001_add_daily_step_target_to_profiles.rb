class AddDailyStepTargetToProfiles < ActiveRecord::Migration[8.1]
  def change
    add_column :profiles, :daily_step_target, :integer
  end
end
