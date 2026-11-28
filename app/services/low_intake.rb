# A logged day with food but under Profile::LOW_INTAKE_KCAL: too little to live on, or a partial log. The app can't
# control what anyone eats; it only notices and encourages. `one_meal` is a day with a single meal (often someone who eats
# once a day, on the OMAD timer or not), so the message can say that meal has to cover the whole day.
class LowIntake
  Result = Data.define(:kcal, :one_meal)

  def self.on(user, date)
    meals = user.meal_logs.where(eaten_on: date)
    kcal = meals.sum(:calories)
    return unless kcal.positive? && kcal < Profile::LOW_INTAKE_KCAL

    Result.new(kcal: kcal, one_meal: meals.distinct.count(:meal_type) == 1)
  end
end
