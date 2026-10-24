class AddPlanToCoachUsages < ActiveRecord::Migration[8.1]
  def change
    # The plan the user was on when the call was made, so cost reports stay accurate after plan changes.
    add_column :coach_usages, :plan, :string
    add_index :coach_usages, [ :plan, :created_at ]
  end
end
