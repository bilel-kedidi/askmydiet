# What a nutritionist should look at first on the clients list: clients who stopped logging, and clients whose recent
# average sits far from their calorie target. Computed for all clients in a few queries.
class ClientAlerts
  QUIET_DAYS = 3
  WINDOW_DAYS = 7
  MIN_LOGGED_DAYS = 3
  EXPIRING_DAYS = 7
  OVER = 1.15
  UNDER = 0.70

  Alert = Struct.new(:kind, :text)

  def initialize(clients)
    @clients = clients
  end

  # { user_id => [Alert, ...] }, only for clients that have at least one.
  def call
    ids = @clients.map(&:id)
    last_meal = MealLog.where(user_id: ids).group(:user_id).maximum(:eaten_on)
    kcal = MealLog.where(user_id: ids, eaten_on: (Date.current - WINDOW_DAYS - 1)..Date.current + 1).group(:user_id, :eaten_on).sum(:calories)

    @clients.to_h { |c| [ c.id, alerts_for(c, last_meal[c.id], kcal.select { |(uid, _), _| uid == c.id }) ] }.reject { |_, a| a.empty? }
  end

  private

  def alerts_for(client, last_meal, days)
    today = client.today
    alerts = []
    linked_long_enough = client.coach_link && client.coach_link.created_at <= QUIET_DAYS.days.ago

    if last_meal.nil? ? linked_long_enough : last_meal <= today - QUIET_DAYS
      alerts << Alert.new(:inactive, last_meal ? "No meal logged for #{(today - last_meal).to_i} days" : "Has not logged any meal yet")
    end

    if (ends = client.coach_link&.expires_at)
      if ends.past?
        alerts << Alert.new(:expired, "Premium ended on #{ends.to_date}: renew it to keep them on your plan")
      elsif ends <= EXPIRING_DAYS.days.from_now
        alerts << Alert.new(:expiring, "Premium ends on #{ends.to_date}")
      end
    end

    recent = days.select { |(_, date), _| date > today - WINDOW_DAYS && date <= today }.values.select(&:positive?)
    target = client.profile&.daily_calorie_target
    if target&.positive? && recent.size >= MIN_LOGGED_DAYS
      avg = recent.sum / recent.size.to_f
      alerts << Alert.new(:over, "Averaging #{avg.round} kcal, over the #{target} target") if avg > target * OVER
      alerts << Alert.new(:under, "Averaging #{avg.round} kcal, well under the #{target} target") if avg < target * UNDER
    end
    alerts
  end
end
