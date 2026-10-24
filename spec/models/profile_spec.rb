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
end
