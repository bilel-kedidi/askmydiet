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
    expect(r[:kg_to_lose]).to eq(10.0)
    expect(r[:estimated_date_at_recommended_pace]).to eq(today + 140) # 10 kg / 0.5 kg per week = 20 weeks
  end

  describe "paces" do
    let(:full) { plan(target_weight_kg: 80, sex: "male", birth_date: Date.new(1990, 5, 1), activity_level: "moderate") }

    it "is empty until sex, birth date and activity are known" do
      expect(plan(target_weight_kg: 80)[:paces]).to eq([])
    end

    it "gives calories and a date per pace, with one recommended" do
      expect(full[:paces].map { |p| p[:weekly_loss_kg] }).to eq([ 0.25, 0.5, 0.75, 1.0 ])
      expect(full[:paces].count { |p| p[:recommended] }).to eq(1)
      half = full[:paces].find { |p| p[:recommended] }
      expect(half[:weekly_loss_kg]).to eq(0.5)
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
      expect(fastest[:effective_weekly_loss_kg]).to be < 1.0
      expect(fastest[:caution]).to match(/minimum safe calories/)
    end
  end
end
