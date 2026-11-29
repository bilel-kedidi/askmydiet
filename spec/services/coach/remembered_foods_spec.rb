require "rails_helper"

# The coach's memory of the user's own foods: products with label values and home-made batches that run out.
RSpec.describe "Coach remembered foods" do
  let(:user) { create(:user) }
  let(:tools) { Coach::Tools.new(user) }
  let(:context) { -> { Coach::ContextBuilder.new(user).call } }

  def log(input) = tools.execute("log_meal", { "meal_type" => "snack", "calories" => 999, "protein_g" => 0, "carbs_g" => 0, "fat_g" => 0 }.merge(input))

  it "remembers a product and logs it later with its own values, scaled to the portion" do
    result = tools.execute("remember_food", { "name" => "Yopro", "serving" => "300 g pot", "calories" => 190, "protein_g" => 24, "carbs_g" => 17, "fat_g" => 2.5 })
    expect(result.error).to be_nil
    expect(result.event[:summary]).to eq("Remembered: Yopro (190 kcal)")
    yopro = user.saved_foods.sole
    expect(context.call).to include("Yopro (300 g pot): 190 kcal, P 24 g, C 17 g, F 2.5 g (id #{yopro.id})")

    result = log("name" => "Yopro", "saved_food_id" => yopro.id, "portions" => 0.5)
    expect(result.error).to be_nil
    expect(user.meal_logs.last).to have_attributes(calories: 95, protein_g: 12, saved_food_id: yopro.id, portions: 0.5)
    expect(result.payload).not_to have_key(:portions_left) # a product never runs out
  end

  it "counts a batch down as portions are eaten and hides it once finished" do
    tools.execute("remember_food", { "name" => "Home brownies", "serving" => "1 piece", "calories" => 250, "portions" => 3 })
    brownies = user.saved_foods.sole

    result = log("saved_food_id" => brownies.id, "portions" => 2)
    expect(result.payload).to include(portions_left: 1)
    expect(result.event[:summary]).to eq("Logged snack: Home brownies (500 kcal) · 1 left")
    expect(context.call).to include("Home brownies (1 piece): 250 kcal [1 portion(s) left]")

    # Eating the same thing again the same day is not a duplicate when the coach says so.
    expect(log("saved_food_id" => brownies.id, "portions" => 1, "repeat" => true).payload).to include(portions_left: 0)
    expect(context.call).to include("Remembered foods: none yet.")

    # Deleting a logged meal gives its portions back.
    user.meal_logs.find_by!(portions: 1).destroy! # ids are random UUIDs, so .last is not the latest meal
    expect(brownies.reload.portions_left).to eq(1)
  end

  it "starts a new batch under the same name without counting the old one against it" do
    tools.execute("remember_food", { "name" => "Home brownies", "calories" => 250, "portions" => 2 })
    food = user.saved_foods.sole
    log("saved_food_id" => food.id, "portions" => 2)
    expect(food.reload).to be_finished

    result = tools.execute("remember_food", { "name" => "home brownies", "calories" => 230, "portions" => 8 })
    expect(result.payload).to include(remembered: "updated", portions_left: 8)
    expect(user.saved_foods.count).to eq(1)
    expect(food.reload).to have_attributes(calories: 230, portions_left: 8)
  end

  it "forgets foods past their last day, and when asked" do
    tools.execute("remember_food", { "name" => "Soup", "calories" => 180, "until" => (user.today - 1).iso8601 })
    expect(context.call).to include("Remembered foods: none yet.")

    tools.execute("remember_food", { "name" => "Soup", "calories" => 180 }) # remembered again: the old last day no longer applies
    soup = user.saved_foods.sole
    expect(soup.expires_on).to be_nil
    expect(tools.execute("forget_food", { "saved_food_id" => soup.id }).event[:summary]).to eq("Forgot: Soup")
    expect(user.saved_foods.reload).to be_empty
  end

  it "only uses the user's own foods" do
    other = create(:user).saved_foods.create!(name: "Secret", calories: 10)
    expect(log("saved_food_id" => other.id).error).to match(/Unknown saved_food_id/)
    expect(tools.execute("forget_food", { "saved_food_id" => other.id }).error).to match(/Unknown/)
    expect(other.reload).to be_persisted
    expect(user.meal_logs.new(name: "x", calories: 1, meal_type: "snack", saved_food: other)).not_to be_valid
  end

  it "keeps remembered foods in the context in wellbeing mode, so \"I had a Yopro\" can still be logged" do
    tools.execute("remember_food", { "name" => "Yopro", "calories" => 190 })
    user.enter_coach_safety_mode!
    expect(context.call).to include("Yopro")
  end
end
