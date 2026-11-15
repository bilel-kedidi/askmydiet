# Runs every minute (config/recurring.yml). Idempotent via reminders.last_sent_on.
class SendDueRemindersJob < ApplicationJob
  queue_as :default

  def perform(now = Time.current, notifier: PushNotifier.new)
    Reminder.enabled.includes(:user).find_each do |reminder|
      next unless reminder.due?(now)
      next if fasting?(reminder, now)

      today = reminder.local_time_at(now).to_date
      reminder.update_column(:last_sent_on, today) # claim first: never double-send
      next if already_done?(reminder, today)

      notifier.notify(reminder.user, title: reminder.title.presence || reminder.default_title,
                                     **({ body: reminder.default_body }.compact),
                                     data: { type: "reminder", kind: reminder.kind, **({ meal_type: reminder.meal_type }.compact) })
    end
  end

  private

  # Nobody wants "time for lunch" in the middle of a fast that has not reached its goal. The fast's own goal reminder
  # tells them when the window opens.
  def fasting?(reminder, now)
    reminder.kind == "meal" && reminder.user.fasts.active.where("started_at + (target_hours * interval '1 hour') > ?", now).exists?
  end

  def already_done?(reminder, today)
    case reminder.kind
    when "weigh_in" then reminder.user.weigh_ins.exists?(measured_on: today)
    when "meal" then reminder.meal_type.present? && reminder.user.meal_logs.exists?(eaten_on: today, meal_type: reminder.meal_type)
    end
  end
end
