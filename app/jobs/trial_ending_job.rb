# Runs hourly (config/recurring.yml). Tells users their free trial ends within a day, once, during the daytime in their time zone.
class TrialEndingJob < ApplicationJob
  queue_as :default

  WINDOW = 24.hours
  DAYTIME = 9..20

  def perform(now = Time.current, notifier: PushNotifier.new)
    User.where(trial_ending_notified_at: nil, trial_ends_at: now..(now + WINDOW)).where(id: Device.select(:user_id)).find_each do |user|
      next unless user.trial? && DAYTIME.cover?(now.in_time_zone(user.time_zone).hour)

      user.update_column(:trial_ending_notified_at, now) # claim first: never double-send
      I18n.with_locale(user.locale) do
        notifier.notify(user, title: I18n.t("server.trial.ending_title"), body: I18n.t("server.trial.ending_body"), data: { type: "trial_ending" })
      end
    end
  end
end
