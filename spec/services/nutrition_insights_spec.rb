require "rails_helper"

RSpec.describe NutritionInsights do
  let(:user) { create(:user) }
  let(:today) { user.today }

  before { user.profile.update!(goal_type: "lose", start_weight_kg: 80, target_weight_kg: 70, height_cm: 175) }

  def eat(days_ago, protein:, carbs: 100, fat: 30, name: "Rice bowl")
    create(:meal_log, user: user, eaten_on: today - days_ago, calories: 600, protein_g: protein, carbs_g: carbs, fat_g: fat, name: name)
  end

  it "says nothing until three days have macros" do
    2.times { |i| eat(i, protein: 20) }
    expect(described_class.new(user).call).to include(enough: false, days: 2)
  end

  it "flags protein clearly below the rough guide (1.4 g/kg while losing)" do
    4.times { |i| eat(i, protein: 50) }
    r = described_class.new(user).call
    expect(r).to include(enough: true, protein_target_g: 112, protein_low: true)
    expect(r[:avg]).to include(protein_g: 50)
  end

  it "is on track when protein meets the guide, and ignores meals without macros" do
    3.times { |i| eat(i, protein: 110) }
    create(:meal_log, user: user, eaten_on: today, calories: 200) # typed by hand
    expect(described_class.new(user).call).to include(protein_low: false, days: 3)
  end

  it "lists the most frequent meals" do
    3.times { |i| eat(i, protein: 60, name: "Rice bowl") }
    eat(0, protein: 60, name: "Omelette")
    expect(described_class.new(user).call[:frequent_meals].first).to eq("rice bowl")
  end

  it "feeds the coach context, but not in wellbeing mode" do
    4.times { |i| eat(i, protein: 50) }
    expect(Coach::ContextBuilder.new(user).call).to include("Intake, last 7 days", "BELOW it", "rice bowl")
    user.enter_coach_safety_mode!
    expect(Coach::ContextBuilder.new(user).call).not_to include("Intake, last 7 days")
  end

  it "gives the app a protein tip only when protein is low" do
    4.times { |i| eat(i, protein: 50) }
    expect(DashboardSummary.new(user).today[:macros][:protein_tip]).to eq(avg_g: 50, target_g: 112, days: 4)
    user.meal_logs.update_all(protein_g: 120)
    expect(DashboardSummary.new(user).today[:macros][:protein_tip]).to be_nil
  end
end
