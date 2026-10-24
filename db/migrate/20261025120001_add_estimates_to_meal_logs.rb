class AddEstimatesToMealLogs < ActiveRecord::Migration[8.1]
  def change
    add_column :meal_logs, :calorie_source, :string, null: false, default: "manual"
    add_column :meal_logs, :estimate_details, :jsonb, null: false, default: {}
  end
end
