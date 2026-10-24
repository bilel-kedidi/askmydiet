require "rails_helper"

RSpec.describe CalorieSuggestion do
  def suggest(**overrides)
    described_class.new(weight_kg: 85, height_cm: 178, age: 35, sex: "male", activity_level: "moderate", **overrides).call
  end

  it "computes Mifflin-St Jeor TDEE minus the deficit" do
    result = suggest(weekly_loss_kg: 0.5)
    expect(result.bmr).to eq(1793)
    expect(result.tdee).to eq(2778)
    expect(result.suggested).to eq(2228)
    expect(result.floor_applied).to be(false)
  end

  it "never suggests below the calorie floor" do
    result = described_class.new(weight_kg: 50, height_cm: 150, age: 60, sex: "female", activity_level: "sedentary",
                                 weekly_loss_kg: 1.0).call
    expect(result.suggested).to eq(Profile::CALORIE_FLOOR)
    expect(result.floor_applied).to be(true)
  end

  it "caps the weekly loss at the safe maximum" do
    expect(suggest(weekly_loss_kg: 3).suggested).to eq(suggest(weekly_loss_kg: Profile::MAX_WEEKLY_LOSS_KG).suggested)
  end
end
