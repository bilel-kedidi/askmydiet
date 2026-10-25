class AddPlanEventAtToUsers < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :plan_event_at, :datetime
  end
end
