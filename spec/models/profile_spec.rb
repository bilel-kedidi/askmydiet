require "rails_helper"

RSpec.describe Profile do
  let(:user) { create(:user) }
  let(:profile) { user.profile }

  it "requires an adult birth date" do
    profile.birth_date = user.today - 17.years
    expect(profile).not_to be_valid
    expect(profile.errors[:birth_date]).to be_present
    profile.birth_date = user.today - 18.years
    expect(profile).to be_valid
    profile.birth_date = user.today - 120.years
    expect(profile).not_to be_valid
  end

  it "rejects calorie targets below the floor" do
    profile.daily_calorie_target = Profile::CALORIE_FLOOR - 1
    expect(profile).not_to be_valid
    profile.daily_calorie_target = Profile::CALORIE_FLOOR
    expect(profile).to be_valid
  end

  it "rejects a target weight giving an underweight BMI" do
    profile.assign_attributes(height_cm: 170, target_weight_kg: 50)
    expect(profile).not_to be_valid
    expect(profile.errors[:target_weight_kg]).to be_present
  end

  it "rejects a target date that requires losing more than 1 kg/week" do
    profile.assign_attributes(start_weight_kg: 90, target_weight_kg: 80, target_date: user.today + 14)
    expect(profile).not_to be_valid
    expect(profile.errors[:target_date]).to be_present
  end

  it "accepts a safe pace" do
    profile.assign_attributes(start_weight_kg: 90, target_weight_kg: 80, target_date: user.today + 140, height_cm: 180)
    expect(profile).to be_valid
  end

  describe "goal types" do
    before { profile.assign_attributes(height_cm: 178, start_weight_kg: 70) }

    it "defaults to losing weight and rejects unknown types" do
      expect(profile.goal_type).to eq("lose")
      profile.goal_type = "bulk"
      expect(profile).not_to be_valid
    end

    it "lose needs a target below the current weight" do
      profile.assign_attributes(goal_type: "lose", target_weight_kg: 75)
      expect(profile).not_to be_valid
      profile.target_weight_kg = 65
      expect(profile).to be_valid
    end

    it "gain needs a target above the current weight and a healthy BMI" do
      profile.assign_attributes(goal_type: "gain", target_weight_kg: 65)
      expect(profile).not_to be_valid
      profile.target_weight_kg = 85 # BMI 26.8
      expect(profile).not_to be_valid
      expect(profile.errors[:target_weight_kg].join).to match(/BMI above 25/)
      profile.target_weight_kg = 75
      expect(profile).to be_valid
    end

    it "gain rejects a target date that needs more than 0.5 kg/week" do
      profile.assign_attributes(goal_type: "gain", target_weight_kg: 75, target_date: user.today + 28)
      expect(profile).not_to be_valid
      expect(profile.errors[:target_date].join).to match(/gaining more than 0.5/)
      profile.target_date = user.today + 140
      expect(profile).to be_valid
    end

    it "maintain needs the target to equal the current weight and ignores dates" do
      profile.assign_attributes(goal_type: "maintain", target_weight_kg: 72)
      expect(profile).not_to be_valid
      profile.assign_attributes(target_weight_kg: 70, target_date: nil)
      expect(profile).to be_valid
    end
  end
end
