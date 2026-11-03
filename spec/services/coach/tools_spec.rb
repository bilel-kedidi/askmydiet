require "rails_helper"

RSpec.describe Coach::Tools do
  let(:user) { create(:user) }
  subject(:tools) { described_class.new(user) }

  it "logs the macros the coach estimated with a meal" do
    result = tools.execute("log_meal", { "name" => "Salade", "calories" => 450, "meal_type" => "lunch", "protein_g" => 30, "carbs_g" => 40.5, "fat_g" => 12 })
    expect(result.error).to be_nil
    expect(user.meal_logs.last).to have_attributes(protein_g: 30, carbs_g: 40.5, fat_g: 12)
  end

  it "logs a meal for today by default" do
    result = tools.execute("log_meal", { "name" => "Salad", "calories" => 450, "meal_type" => "lunch" })
    expect(result.error).to be_nil
    expect(user.meal_logs.last).to have_attributes(name: "Salad", calories: 450, eaten_on: user.today)
    expect(result.event[:summary]).to eq("Logged lunch: Salad (450 kcal)")
  end

  it "returns validation errors to the model instead of raising" do
    result = tools.execute("log_meal", { "name" => "x", "calories" => -5, "meal_type" => "lunch" })
    expect(result.payload[:ok]).to be(false)
    expect(result.error).to include("Calories")
  end

  it "rejects malformed dates" do
    result = tools.execute("log_weight", { "weight_kg" => 80, "date" => "yesterday" })
    expect(result.error).to match(/Invalid date/)
  end

  it "logs workouts and weigh-ins, and refuses a second weigh-in the same day" do
    expect(tools.execute("log_workout", { "workout_type" => "run", "duration_min" => 30 }).error).to be_nil
    expect(tools.execute("log_weight", { "weight_kg" => 82.4 }).error).to be_nil
    expect(tools.execute("log_weight", { "weight_kg" => 82.0 }).error).to match(/Measured on/)
  end

  it "logs water" do
    result = tools.execute("log_water", { "amount_ml" => 500 })
    expect(result.error).to be_nil
    expect(user.water_logs.last.amount_ml).to eq(500)
    expect(result.event[:summary]).to eq("Logged water: 500 ml")
    expect(tools.execute("log_water", { "amount_ml" => -5 }).error).to match(/Amount ml/)
  end

  it "summarises today and the week" do
    create(:meal_log, user: user, eaten_on: user.today, calories: 500)
    expect(tools.execute("get_today_summary", {}).payload[:calories][:consumed]).to eq(500)
    expect(tools.execute("get_week_summary", {}).payload[:days].size).to eq(7)
  end

  describe "save_recipe" do
    let(:input) { { "title" => "Wraps", "servings" => 4, "calories_per_serving" => 140, "ingredients" => [ "2 eggs", "1 courgette" ], "steps" => [ "Mix", "Bake" ] } }

    it "saves the recipe and reports it as a card" do
      result = tools.execute("save_recipe", input)
      expect(result.error).to be_nil
      expect(result.recipe).to have_attributes(title: "Wraps", servings: 4, ingredients: [ "2 eggs", "1 courgette" ])
      expect(result.event).to include(name: "save_recipe", recipe_id: result.recipe.id, summary: "Saved recipe: Wraps")
    end

    it "keeps one emoji and drops anything else" do
      expect(tools.execute("save_recipe", input.merge("emoji" => "🍰 cake")).recipe.emoji).to eq("🍰")
      expect(tools.execute("save_recipe", input.merge("emoji" => "yum")).recipe.emoji).to be_nil
    end

    it "returns validation errors to the model" do
      expect(tools.execute("save_recipe", input.merge("steps" => [])).error).to match(/Steps/)
      expect(Recipe.count).to eq(0)
    end
  end

  describe "propose_plan_change" do
    let!(:item) { create(:plan_item, user: user, title: "Run", kind: "workout") }

    it "creates a pending proposal without changing the plan" do
      result = tools.execute("propose_plan_change", { "summary" => "Shorter run",
                                                       "changes" => [ { "action" => "update", "plan_item_id" => item.id, "fields" => { "target_duration_min" => 20 } } ] })
      expect(result.error).to be_nil
      expect(result.proposal).to be_pending
      expect(item.reload.target_duration_min).to be_nil
    end

    it "refuses calorie targets below the safety floor" do
      result = tools.execute("propose_plan_change", { "summary" => "Eat less", "changes" => [ { "action" => "set_calorie_target", "calories" => 900 } ] })
      expect(result.error).to match(/Daily calorie target/)
      expect(PlanChangeProposal.count).to eq(0)
    end

    it "refuses changes to items the user doesn't own" do
      other = create(:plan_item)
      result = tools.execute("propose_plan_change", { "summary" => "x", "changes" => [ { "action" => "remove", "plan_item_id" => other.id } ] })
      expect(result.error).to match(/not found/)
    end

    it "rejects unknown actions and empty change lists" do
      expect(tools.execute("propose_plan_change", { "summary" => "x", "changes" => [ { "action" => "delete_everything" } ] }).error).to match(/unknown action/)
      expect(tools.execute("propose_plan_change", { "summary" => "x", "changes" => [] }).error).to match(/non-empty/)
    end
  end

  it "enters wellbeing mode when flagging a concern" do
    tools.execute("flag_wellbeing_concern", { "reason" => "restricting" })
    expect(user.reload.coach_safety_mode?).to be(true)
  end

  it "returns an error for unknown tools" do
    expect(tools.execute("drop_tables", {}).error).to match(/Unknown tool/)
  end
end
