# Calories eaten against calories burned, day by day, so a day reads as a loss day (eaten well under burned) or a gain
# day. Burned is an estimate: resting energy (Mifflin-St Jeor at the weight of that day, with no exercise assumed) plus
# the exercise on top of it, taken from the health platform when connected, otherwise from logged workouts.
# Days with no meal logged have no verdict, and without a complete profile there is nothing to compare against.
class EnergyBalance
  RESTING_FACTOR = 1.2 # sedentary multiplier: exercise is added on top, never double counted
  EVEN_BAND = 50       # within this many kcal of burned counts as an even day
  MAX_DAYS = 120

  def initialize(user, range)
    @user = user
    @to = range.end
    @from = [ range.begin, @to - (MAX_DAYS - 1) ].max
    @profile = user.profile
  end

  def days
    eaten = @user.meal_logs.between(@from, @to).group(:eaten_on).sum(:calories)
    meals = @user.meal_logs.between(@from, @to).group(:eaten_on).count
    watch = @user.daily_activities.between(@from, @to).pluck(:date, :active_kcal).to_h
    workouts = @user.workout_logs.done.between(@from, @to).group(:performed_on).sum(:calories_burned)
    weights = @user.weigh_ins.where(measured_on: ..@to).order(:measured_on).pluck(:measured_on, :weight_kg)

    (@from..@to).map do |date|
      logged = meals.fetch(date, 0).positive?
      active = watch[date] || workouts.fetch(date, 0)
      burned = resting(date, weights) && (resting(date, weights) + active)
      balance = logged && burned ? eaten.fetch(date, 0) - burned : nil
      { date: date, eaten: eaten.fetch(date, 0), burned: burned, balance: balance, kind: kind(balance) }
    end
  end

  private

  def resting(date, weights)
    @resting ||= {}
    return @resting[date] if @resting.key?(date)

    @resting[date] = compute_resting(date, weights)
  end

  def compute_resting(date, weights)
    weight = weights.reverse_each.find { |on, _| on <= date }&.last || @profile&.start_weight_kg
    age = @profile&.age(on: date)
    return unless weight && age && @profile.height_cm && @profile.sex

    bmr = (10 * weight.to_f) + (6.25 * @profile.height_cm.to_f) - (5 * age) + (@profile.sex == "male" ? 5 : -161)
    (bmr * RESTING_FACTOR).round
  end

  def kind(balance)
    return unless balance

    if balance <= -EVEN_BAND then "loss"
    elsif balance >= EVEN_BAND then "gain"
    else "even"
    end
  end
end
