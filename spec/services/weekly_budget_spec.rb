require "rails_helper"

RSpec.describe WeeklyBudget do
  let(:user) { create(:user, time_zone: "Europe/Paris") }
  let(:monday) { Date.new(2026, 11, 23) }
  let(:target) { 2000 }

  before do
    profile = user.profile || user.build_profile
    profile.update!(goal_type: "lose", daily_calorie_target: target)
  end

  def eat(day_offset, kcal) = create(:meal_log, user: user, eaten_on: monday + day_offset, calories: kcal)

  def budget(day_offset) = described_class.new(user.reload, date: monday + day_offset).call

  it "is on track when lighter days cover a heavier one" do
    eat(0, 1700)
    eat(1, 2300)
    expect(budget(2)).to include(status: "on_track", week_over_kcal: 0, adjusted_target: nil, light_snacks: [])
  end

  it "spreads an overshoot over the days after today and offers light snacks" do
    eat(0, 2000)
    eat(2, 3000) # Wednesday
    result = budget(2)

    expect(result).to include(status: "today_over", today_over_kcal: 1000, week_over_kcal: 1000,
                              adjusted_target: 1750, daily_cut: 250, plan_days: 4, recovered_kcal: 1000, leftover_kcal: 0)
    expect(result[:light_snacks]).to include(key: "orange", kcal: 60)
    expect(result[:days].map { |d| d[:target] }).to eq([ 2000, 2000, 2000, 1750, 1750, 1750, 1750 ])
  end

  it "keeps the same plan the next day when it was followed" do
    eat(2, 3000)
    eat(3, 1750)
    expect(budget(4)).to include(status: "week_over", adjusted_target: 1750, plan_days: 3)
  end

  it "caps the cut and lets the rest go" do
    eat(4, 5000) # Friday, two days left
    expect(budget(4)).to include(daily_cut: 300, plan_days: 2, recovered_kcal: 600, leftover_kcal: 2400)
  end

  it "has nothing to spread on Sunday: Monday starts fresh" do
    eat(6, 4000)
    expect(budget(6)).to include(status: "today_over", adjusted_target: nil, plan_days: 0, leftover_kcal: 2000)
  end

  it "never goes under the calorie floor" do
    user.profile.update!(daily_calorie_target: Profile::CALORIE_FLOOR + 50)
    eat(0, 4000)
    expect(budget(1)[:adjusted_target]).to eq(Profile::CALORIE_FLOOR)
  end

  it "leaves today out once it no longer fits under the lighter target" do
    eat(0, 3000)
    eat(1, 1900)
    result = budget(1)
    expect(result).to include(status: "week_over", plan_days: 5, daily_cut: 200)
    expect(result[:days][1][:target]).to eq(2000)
  end

  it "does not treat a barely logged day as saved calories" do
    eat(0, 300)
    eat(1, 2600)
    expect(budget(1)[:week_over_kcal]).to eq(600)
  end

  it "estimates the week against what is burned when the profile allows it" do
    user.profile.update!(sex: "male", height_cm: 180, birth_date: Date.new(1990, 1, 1), start_weight_kg: 100)
    eat(2, 3500)
    expect(budget(2)[:balance_kcal]).to be > 0
  end

  it "stays silent for gain goals, no target or an empty week" do
    expect(budget(2)).to be_nil
    eat(2, 3000)
    user.profile.update!(goal_type: "gain")
    expect(budget(2)).to be_nil
    user.profile.update!(goal_type: "lose", daily_calorie_target: nil)
    expect(budget(2)).to be_nil
  end

  it "shows the budget in wellbeing mode, but never a catch-up plan" do
    eat(2, 3000)
    user.enter_coach_safety_mode!
    expect(budget(2)).to include(status: "today_over", wellbeing_mode: true, adjusted_target: nil, daily_cut: 0, plan_days: 0)
    expect(budget(2)[:days].map { |d| d[:target] }.uniq).to eq([ target ])
  end

  it "reaches the coach's context and the log_meal result" do
    result = Coach::Tools.new(user).execute("log_meal", { "name" => "Feast", "calories" => 3000, "meal_type" => "dinner" })
    expect(result.payload[:week_budget]).to include(status: "today_over")
    expect(Coach::ContextBuilder.new(user.reload).call).to include("Weekly budget: 14000 kcal")
  end

  describe "the morning-after check-in" do
    let(:notifier) { instance_double(PushNotifier, notify: 1) }
    let(:thursday_9am) { Time.utc(2026, 11, 26, 8, 5) }

    before { create(:device, user: user) }

    def run = Coach::Checkins.new(llm: FakeLlm.new([]), notifier: notifier, now: thursday_9am).run

    it "encourages once after a big day" do
      eat(2, 3000)
      2.times { run }
      expect(user.coach_checkins.pluck(:kind)).to eq([ "after_overshoot" ])
      expect(notifier).to have_received(:notify).once
    end

    it "says nothing after a normal day" do
      eat(2, 2100)
      run
      expect(user.coach_checkins).to be_empty
    end
  end
end
