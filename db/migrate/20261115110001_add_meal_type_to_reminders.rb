class AddMealTypeToReminders < ActiveRecord::Migration[8.1]
  def change
    add_column :reminders, :meal_type, :string
  end
end
