require "rails_helper"

RSpec.describe "Eating too little" do
  let(:user) { create(:user, time_zone: "Europe/Paris") }
  let(:notifier) { instance_double(PushNotifier, notify: 1) }
  let(:thursday_9am) { Time.utc(2026, 11, 26, 8, 5) } # 09:05 Paris
  let(:wednesday) { Date.new(2026, 11, 25) }

  before { create(:device, user: user) }

  def run(now = thursday_9am) = Coach::Checkins.new(llm: FakeLlm.new([]), notifier: notifier, now: now).run
  def eat(kcal, on: wednesday) = create(:meal_log, user: user, eaten_on: on, calories: kcal)

  it "nudges the morning after a day logged under 700 kcal, at most every few days" do
    eat(250)
    create(:meal_log, user: user, eaten_on: wednesday, meal_type: "breakfast", calories: 200)
    2.times { run }
    expect(user.coach_checkins.pluck(:kind)).to eq([ "low_intake" ])
    expect(notifier).to have_received(:notify).with(user, hash_including(body: /needs more/)).once
  end

  it "says nothing for a normal day or a day with nothing logged" do
    eat(1500)
    run
    expect(user.coach_checkins).to be_empty
    run(thursday_9am + 1.day) # Thursday had no meals at all: that is a missed day, not a low one
    expect(user.coach_checkins.pluck(:kind)).not_to include("low_intake")
  end

  it "still nudges in wellbeing mode, from the template, with no numbers" do
    user.enter_coach_safety_mode!
    eat(150)
    create(:meal_log, user: user, eaten_on: wednesday, meal_type: "breakfast", calories: 150)
    run
    message = user.conversations.first.messages.last
    expect(message.content).to eq(Coach::Texts.checkin_fallback("low_intake", "en"))
    expect(message.content).not_to match(/\d/)
  end

  it "flags it on the dashboard and in the coach's context" do
    today = user.today
    eat(500, on: today - 1)
    expect(DashboardSummary.new(user).today[:low_intake_yesterday]).to be(true)
    expect(Coach::ContextBuilder.new(user).call).to include("LOW INTAKE: yesterday's log totals 500 kcal")
    user.enter_coach_safety_mode!
    context = Coach::ContextBuilder.new(user.reload).call
    expect(context).to include("very little food").and(satisfy { |c| !c.include?("500") })
  end

  describe "a single small meal (eating once a day, on the OMAD timer or not)" do
    it "says that one meal has to cover the whole day" do
      eat(600)
      run
      expect(user.conversations.first.messages.last.content).to eq(Coach::Texts.low_intake_one_meal("en"))
      expect(LowIntake.on(user, wednesday).one_meal).to be(true)
    end

    it "counts several items of the same meal as one meal, and two meals as not one" do
      create(:meal_log, user: user, eaten_on: wednesday, meal_type: "dinner", calories: 300)
      create(:meal_log, user: user, eaten_on: wednesday, meal_type: "dinner", calories: 200)
      expect(LowIntake.on(user, wednesday).one_meal).to be(true)
      create(:meal_log, user: user, eaten_on: wednesday, meal_type: "breakfast", calories: 100)
      expect(LowIntake.on(user, wednesday).one_meal).to be(false)
    end

    it "is not flagged when that one meal is big enough" do
      eat(1500)
      expect(LowIntake.on(user, wednesday)).to be_nil
    end

    it "tells the dashboard and the coach" do
      eat(600, on: user.today - 1)
      expect(DashboardSummary.new(user).today).to include(low_intake_yesterday: true, low_intake_one_meal: true)
      expect(Coach::ContextBuilder.new(user).call).to include("in a single meal")
    end
  end
end
