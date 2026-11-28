# Lets the coach remember foods. A saved food can be a batch with a limited number of portions (home brownies) and/or
# have a last day; meal logs point back to it so the portions left are always counted from what was really eaten.
class AddCoachMemoryToSavedFoods < ActiveRecord::Migration[8.1]
  def change
    add_column :saved_foods, :portions_total, :decimal, precision: 7, scale: 2
    add_column :saved_foods, :expires_on, :date

    add_reference :meal_logs, :saved_food, type: :uuid, foreign_key: { on_delete: :nullify }
    add_column :meal_logs, :portions, :decimal, precision: 5, scale: 2
  end
end
