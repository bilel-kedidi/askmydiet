# Everything a user entered or the app derived for them, as one JSON-ready hash ("download my data"). Photos are listed
# (date, note) but not embedded; the coach conversation is included as written.
class AccountExport
  MAX_MESSAGES = 5000

  def initialize(user, now: Time.current)
    @user = user
    @now = now
  end

  def call
    {
      exported_at: @now.iso8601,
      account: UserResource.new(@user).to_h.merge(created_at: @user.created_at.iso8601),
      profile: @user.profile && ProfileResource.new(@user.profile).to_h,
      plan_items: list(PlanItemResource, @user.plan_items.order(:created_at)),
      meals: list(MealLogResource, @user.meal_logs.with_attached_photo.order(:eaten_on, :created_at)),
      challenges: @user.challenges.order(:started_on).map { |c| c.slice(:key, :started_on, :completed_on, :closed_at) },
      weigh_ins: list(WeighInResource, @user.weigh_ins.order(:measured_on)),
      waist_measurements: list(WaistMeasurementResource, @user.waist_measurements.order(:measured_on)),
      workouts: list(WorkoutLogResource, @user.workout_logs.order(:created_at)),
      water: list(WaterLogResource, @user.water_logs.order(:logged_on)),
      reminders: list(ReminderResource, @user.reminders.order(:created_at)),
      saved_foods: list(SavedFoodResource, @user.saved_foods.with_portions_eaten.order(:name)),
      recipes: list(RecipeResource, @user.recipes.with_attached_photo.order(:created_at)),
      progress_photos: list(ProgressPhotoResource, @user.progress_photos.order(:taken_on)),
      coach_messages: list(MessageResource, coach_messages)
    }
  end

  private

  def list(resource, scope) = resource.new(scope).to_h

  def coach_messages
    Message.where(conversation_id: @user.conversations.select(:id)).for_display.order(:created_at).limit(MAX_MESSAGES)
  end
end
