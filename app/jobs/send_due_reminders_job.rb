# Runs every minute (config/recurring.yml). Idempotent via reminders.last_sent_on.
class SendDueRemindersJob < ApplicationJob
  queue_as :default

  def perform(now = Time.current, notifier: PushNotifier.new)
    candidates(now).includes(:user).find_each do |reminder|
      next unless reminder.due?(now)
      next if fasting?(reminder, now)

      today = reminder.local_time_at(now).to_date
      reminder.update_column(:last_sent_on, today) # claim first: never double-send
      next if already_done?(reminder, today)

      send_push(reminder, notifier)
    end
  end

  private

  def send_push(reminder, notifier)
    notifier.notify(reminder.user, title: reminder.title.presence || reminder.default_title,
                                   **({ body: reminder.default_body }.compact),
                                   data: { type: "reminder", kind: reminder.kind, **({ meal_type: reminder.meal_type }.compact) })
  rescue StandardError => e
    # One failed push must not keep everyone after it from being reminded.
    Rails.logger.error("Reminder #{reminder.id} failed: #{e.class}: #{e.message}")
  end

  # Only the reminders whose local time fell within the last few minutes where their user is, picked by the database.
  # Reminder#due? still has the final say.
  def candidates(now)
    enabled = Reminder.enabled.joins(:user)
    zones = enabled.distinct.pluck("users.time_zone")
    windows = zones.group_by { |zone| window(now.in_time_zone(ActiveSupport::TimeZone[zone] || ActiveSupport::TimeZone["UTC"])) }

    windows.map do |(wday, from, to), names|
      enabled.where(users: { time_zone: names })
             .where("reminders.local_time BETWEEN ? AND ?", from, to)
             .where("? = ANY (reminders.days_of_week)", wday)
    end.reduce(:or) || Reminder.none
  end

  # [weekday, earliest, latest] as wall-clock times, from GRACE ago (but not before midnight) to now. When clocks
  # change, ten minutes ago on the clock and ten real minutes ago differ: the earlier one is used.
  def window(local)
    minute = (local.hour * 60) + local.min
    grace = Reminder::GRACE.in_minutes.to_i
    earlier = local - Reminder::GRACE
    from = [ minute - grace, (earlier.to_date == local.to_date ? (earlier.hour * 60) + earlier.min : 0) ].min.clamp(0, minute)
    [ local.wday, format("%02d:%02d:00", *from.divmod(60)), format("%02d:%02d:59.999999", local.hour, local.min) ]
  end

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
