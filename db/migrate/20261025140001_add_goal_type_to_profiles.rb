class AddGoalTypeToProfiles < ActiveRecord::Migration[8.1]
  def change
    add_column :profiles, :goal_type, :string, null: false, default: "lose"
  end
end
