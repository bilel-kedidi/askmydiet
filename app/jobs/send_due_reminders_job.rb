# Runs every minute (config/recurring.yml). Idempotent via reminders.last_sent_on.
class SendDueRemindersJob < ApplicationJob
  queue_as :default

  def perform(now = Time.current, notifier: PushNotifier.new)
    Reminder.enabled.includes(:user).find_each do |reminder|
      next unless reminder.due?(now)

      today = reminder.local_time_at(now).to_date
      reminder.update_column(:last_sent_on, today) # claim first: never double-send
      next if already_done?(reminder, today)

      notifier.notify(reminder.user, title: reminder.title.presence || reminder.default_title,
                                     data: { type: "reminder", kind: reminder.kind })
    end
  end

  private

  def already_done?(reminder, today)
    reminder.kind == "weigh_in" && reminder.user.weigh_ins.exists?(measured_on: today)
  end
end
