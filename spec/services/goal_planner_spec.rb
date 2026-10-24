require "rails_helper"

RSpec.describe GoalPlanner do
  let(:today) { Date.new(2026, 10, 24) }

  def plan(**o) = described_class.new(height_cm: 178, weight_kg: 90, today: today, **o).call

  it "suggests a target near BMI 22.5, capped at 15% of current weight" do
    expect(plan[:suggested_target_kg]).to eq(76.5) # 22.5 * 1.78^2 = 71.3, capped at 90 * 0.85 = 76.5
    expect(plan[:bmi_category]).to eq("overweight")
    expect(plan[:loss_recommended]).to be(true)
  end

  it "suggests the ideal weight when it is within the cap" do
    expect(plan(target_weight_kg: nil)[:suggested_target_kg]).to be > 71
    r = described_class.new(height_cm: 178, weight_kg: 80, today: today).call
    expect(r[:suggested_target_kg]).to eq(71.5)
  end

  it "doesn't recommend losing weight below the healthy BMI range" do
    r = described_class.new(height_cm: 178, weight_kg: 55, today: today).call
    expect(r[:bmi_category]).to eq("underweight")
    expect(r[:loss_recommended]).to be(false)
    expect(r[:suggested_target_kg]).to eq(55)
    expect(r[:warnings].first).to match(/doctor/)
  end

  it "doesn't suggest a goal for someone already at a healthy weight" do
    r = described_class.new(height_cm: 178, weight_kg: 70, today: today).call
    expect(r[:loss_recommended]).to be(false)
    expect(r[:suggested_target_kg]).to eq(70)
  end

  describe "target options" do
    it "offers the top of the healthy range, a milestone and the ideal weight, nearest first" do
      expect(plan[:target_options]).to eq([
        { label: "Top of healthy range", weight_kg: 78.8 },
        { label: "First milestone", weight_kg: 76.5 },
        { label: "Ideal weight", weight_kg: 71.5 }
      ])
    end

    it "never offers a weight below a healthy BMI or at/above the current weight" do
      min = (18.5 * 1.78**2).ceil(1)
      expect(plan[:target_options].map { |o| o[:weight_kg] }).to all(be >= min)
      r = described_class.new(height_cm: 178, weight_kg: 70, today: today).call
      expect(r[:target_options].map { |o| o[:label] }).not_to include("Top of healthy range")
    end

    it "offers nothing when underweight, and merges coinciding options" do
      expect(described_class.new(height_cm: 178, weight_kg: 55, today: today).call[:target_options]).to eq([])
      r = described_class.new(height_cm: 178, weight_kg: 80, today: today).call
      expect(r[:target_options].map { |o| o[:weight_kg] }.uniq.size).to eq(r[:target_options].size)
    end
  end

  it "rejects targets that are not below the current weight or that give an underweight BMI" do
    expect(plan(target_weight_kg: 95)[:target_error]).to match(/below your current weight/)
    expect(plan(target_weight_kg: 55)[:target_error]).to match(/healthy BMI/)
    expect(plan(target_weight_kg: 80)[:target_error]).to be_nil
  end

  it "estimates a date at the recommended pace" do
    r = plan(target_weight_kg: 80)
    expect(r[:kg_to_change]).to eq(10.0)
    expect(r[:estimated_date_at_recommended_pace]).to eq(today + 140) # 10 kg / 0.5 kg per week = 20 weeks
  end

  describe "paces" do
    let(:full) { plan(target_weight_kg: 80, sex: "male", birth_date: Date.new(1990, 5, 1), activity_level: "moderate") }

    it "is empty until sex, birth date and activity are known" do
      expect(plan(target_weight_kg: 80)[:paces]).to eq([])
    end

    it "gives calories and a date per pace, with one recommended" do
      expect(full[:paces].map { |p| p[:weekly_kg] }).to eq([ 0.25, 0.5, 0.75, 1.0 ])
      expect(full[:paces].count { |p| p[:recommended] }).to eq(1)
      half = full[:paces].find { |p| p[:recommended] }
      expect(half[:weekly_kg]).to eq(0.5)
      expect(half[:target_date]).to be > today
      calories = full[:paces].map { |p| p[:daily_calories] }
      expect(calories).to eq(calories.sort.reverse) # faster pace => fewer calories
    end

    it "warns about the fastest pace" do
      expect(full[:paces].last[:caution]).to match(/Fast/)
    end

    it "never goes below the calorie floor and reflects the slower real pace" do
      r = described_class.new(height_cm: 160, weight_kg: 62, sex: "female", birth_date: Date.new(1960, 1, 1),
                              activity_level: "sedentary", target_weight_kg: 55, today: today).call
      fastest = r[:paces].last
      expect(fastest[:daily_calories]).to eq(Profile::CALORIE_FLOOR)
      expect(fastest[:floor_applied]).to be(true)
      expect(fastest[:effective_weekly_kg]).to be < 1.0
      expect(fastest[:caution]).to match(/minimum safe calories/)
    end
  end

  describe "maintain" do
    def maintain(**o) = described_class.new(height_cm: 178, weight_kg: 80, goal_type: "maintain", today: today, **o).call

    it "targets the current weight with no change and no options" do
      r = maintain
      expect(r).to include(goal_type: "maintain", target_weight_kg: 80.0, kg_to_change: 0.0, target_options: [], target_error: nil, goal_recommended: true)
      expect(r[:estimated_date_at_recommended_pace]).to be_nil
    end

    it "gives one pace: eating at your daily energy use" do
      r = maintain(sex: "male", birth_date: Date.new(1990, 5, 1), activity_level: "moderate")
      expect(r[:paces].size).to eq(1)
      pace = r[:paces].first
      expect(pace).to include(weekly_kg: 0.0, recommended: true, target_date: nil, caution: nil)
      expect(pace[:daily_calories]).to eq(CalorieSuggestion.new(weight_kg: 80, height_cm: 178, age: 36, sex: "male", activity_level: "moderate", weekly_loss_kg: 0).call.suggested)
    end
  end

  describe "gain" do
    def gain(weight: 65, **o) = described_class.new(height_cm: 178, weight_kg: weight, goal_type: "gain", today: today, **o).call
    let(:person) { { sex: "male", birth_date: Date.new(1990, 5, 1), activity_level: "moderate" } }

    it "suggests a modest first target and offers gains within a healthy BMI" do
      r = gain
      expect(r[:goal_recommended]).to be(true)
      expect(r[:suggested_target_kg]).to eq(68.5) # +5%, rounded to 0.5 kg
      expect(r[:target_options].map { |o| o[:label] }).to eq([ "Small gain", "Moderate gain", "Larger gain" ])
      expect(r[:target_options].map { |o| o[:weight_kg] }).to all(be > 65).and all(be <= 78.8)
      expect(r[:target_options].map { |o| o[:weight_kg] }).to eq(r[:target_options].map { |o| o[:weight_kg] }.sort)
    end

    it "offers a healthy-weight goal for someone underweight, starting with a capped first step and a warning" do
      r = gain(weight: 55)
      expect(r[:bmi_category]).to eq("underweight")
      expect(r[:target_options].map { |o| o[:label] }).to include("Healthy weight")
      expect(r[:target_options].last).to eq({ label: "Healthy weight", weight_kg: 63.5 }) # BMI 20, the furthest option
      expect(r[:suggested_target_kg]).to eq(60.5) # first goal capped at +10%
      expect(r[:warnings].first).to match(/doctor or dietitian/)
    end

    it "does not recommend gaining when BMI is already above the healthy range" do
      r = gain(weight: 90)
      expect(r[:goal_recommended]).to be(false)
      expect(r[:target_options]).to eq([])
      expect(r[:warnings].first).to match(/isn't recommended/)
    end

    it "rejects targets that are not above the current weight or exceed a healthy BMI" do
      expect(gain(target_weight_kg: 60)[:target_error]).to match(/above your current weight/)
      expect(gain(target_weight_kg: 85)[:target_error]).to match(/above a healthy BMI/)
      expect(gain(target_weight_kg: 70)[:target_error]).to be_nil
    end

    it "gives a calorie surplus that grows with pace, capped at 0.5 kg/week" do
      r = gain(target_weight_kg: 72, **person)
      expect(r[:paces].map { |p| p[:weekly_kg] }).to eq([ 0.1, 0.25, 0.5 ])
      calories = r[:paces].map { |p| p[:daily_calories] }
      expect(calories).to eq(calories.sort)
      maintenance = CalorieSuggestion.new(weight_kg: 65, height_cm: 178, age: 36, sex: "male", activity_level: "moderate", weekly_loss_kg: 0).call.suggested
      expect(calories).to all(be > maintenance)
      expect(calories.last - maintenance).to be <= 560 # about 0.5 kg/week
      expect(r[:paces].find { |p| p[:recommended] }[:weekly_kg]).to eq(0.25)
      expect(r[:paces].last[:caution]).to match(/Fast/)
      expect(r[:paces].map { |p| p[:target_date] }).to eq(r[:paces].map { |p| p[:target_date] }.sort.reverse)
    end
  end
end
