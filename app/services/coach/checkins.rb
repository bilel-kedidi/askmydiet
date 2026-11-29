module Coach
  # Proactive check-ins, run every ~15 minutes by CoachCheckinsJob. Idempotent per user/kind/local day.
  class Checkins
    MISSED_DAY_HOUR = 9
    WEEKLY_HOUR = 18 # Sundays
    DAILY_HOUR = 21
    MISSED_DAY_COOLDOWN = 3.days
    OVERSHOOT_KCAL = 300 # yesterday this far over the target gets a "don't give up" note in the morning
    OVERSHOOT_COOLDOWN = 3.days

    def initialize(llm: LlmClient.new, notifier: PushNotifier.new, now: Time.current)
      @llm = llm
      @notifier = notifier
      @now = now
    end

    # Calls the block for every check-in that is due; without a block it writes and sends them itself, one by one.
    def run(&dispatch)
      dispatch ||= method(:deliver)
      zones = zones_with_a_check_in_hour
      return if zones.empty?

      candidates.where(time_zone: zones).find_each do |user|
        kind = kind_for(user)
        dispatch.call(user, kind) if kind
      end
    end

    # One check-in picked by an earlier #run. The user may have opted out or entered wellbeing mode since, so that is
    # checked again. The coach_checkins row (unique per user, kind and day) stops it from being sent twice.
    def send_one(user_id, kind)
      user = candidates.find_by(id: user_id)
      return unless user
      return if user.coach_safety_mode? && kind != "low_intake"

      deliver(user, kind)
    end

    private

    def candidates = User.where(coach_checkins_enabled: true).where(id: Device.select(:user_id))

    # Check-ins only go out at a few local hours, so users elsewhere aren't loaded or queried at all.
    def zones_with_a_check_in_hour
      candidates.distinct.pluck(:time_zone).select do |name|
        local = @now.in_time_zone(ActiveSupport::TimeZone[name] || ActiveSupport::TimeZone["UTC"])
        [ MISSED_DAY_HOUR, DAILY_HOUR ].include?(local.hour) || (local.wday.zero? && local.hour == WEEKLY_HOUR)
      end
    end

    # In wellbeing mode only the "eat enough" nudge goes out, from a template with no numbers.
    def kind_for(user)
      return due_kind(user) unless user.coach_safety_mode?

      "low_intake" if low_intake_due?(user)
    end

    def due_kind(user)
      local = @now.in_time_zone(ActiveSupport::TimeZone[user.time_zone] || ActiveSupport::TimeZone["UTC"])
      return "low_intake" if low_intake_due?(user)
      return "weekly" if local.wday.zero? && local.hour == WEEKLY_HOUR
      return "daily" if local.hour == DAILY_HOUR && logged_today?(user, local.to_date)
      return "missed_day" if local.hour == MISSED_DAY_HOUR && missed_yesterday?(user, local.to_date)
      return "after_overshoot" if local.hour == MISSED_DAY_HOUR && overshot_yesterday?(user, local.to_date)

      nil
    end

    # The evening recap only goes to people who logged something today; the others get the missed-day nudge tomorrow.
    def logged_today?(user, today)
      user.meal_logs.exists?(eaten_on: today) || user.workout_logs.done.exists?(performed_on: today) || user.water_logs.exists?(logged_on: today)
    end

    def missed_yesterday?(user, today)
      yesterday = today - 1
      return false if user.meal_logs.exists?(eaten_on: yesterday) || user.workout_logs.done.exists?(performed_on: yesterday)
      return false unless user.meal_logs.between(today - 14, yesterday - 1).exists? # skip users who've already drifted away
      return false if user.coach_checkins.where(kind: "missed_day", local_date: (today - MISSED_DAY_COOLDOWN.in_days.to_i)..).exists?

      true
    end

    # The morning after a day with food logged but under the low-intake line: encourage eating enough, every few days at most.
    def low_intake_due?(user)
      local = @now.in_time_zone(ActiveSupport::TimeZone[user.time_zone] || ActiveSupport::TimeZone["UTC"])
      return false unless local.hour == MISSED_DAY_HOUR

      today = local.to_date
      return false unless LowIntake.on(user, today - 1)

      !user.coach_checkins.where(kind: "low_intake", local_date: (today - OVERSHOOT_COOLDOWN.in_days.to_i)..).exists?
    end

    # The morning after a big day is when "oh well, too late" sets in. Not sent to gain goals, and not every day.
    def overshot_yesterday?(user, today)
      profile = user.profile
      return false unless profile&.daily_calorie_target && profile.goal_type != "gain"
      return false if user.meal_logs.where(eaten_on: today - 1).sum(:calories) < profile.daily_calorie_target + OVERSHOOT_KCAL

      !user.coach_checkins.where(kind: "after_overshoot", local_date: (today - OVERSHOOT_COOLDOWN.in_days.to_i)..).exists?
    end

    def deliver(user, kind)
      local_date = @now.in_time_zone(ActiveSupport::TimeZone[user.time_zone] || ActiveSupport::TimeZone["UTC"]).to_date
      checkin = user.coach_checkins.create!(kind: kind, local_date: local_date)
      conversation = Conversation.current_for(user)
      text = generate(user, conversation, kind)
      message = conversation.messages.create!(role: "assistant", kind: "checkin", content: text)
      checkin.update!(message: message)
      @notifier.notify(user, title: "Coach", body: text, data: { type: "coach_checkin", kind: kind })
    rescue ActiveRecord::RecordNotUnique, ActiveRecord::RecordInvalid
      nil # already sent for this day
    end

    def generate(user, conversation, kind)
      # Free plans get the same check-ins from templates, so they cost nothing; premium gets personalised text.
      limiter = RateLimiter.new(user, now: @now)
      return fallback(kind, user) unless limiter.limits.ai_checkins && limiter.budget_left? && !user.coach_safety_mode?

      context = ContextBuilder.new(user, conversation: conversation, now: @now).call
      ask = case kind
      when "weekly" then "It is the end of the week. Recap how the week went and suggest one focus for next week."
      when "daily" then "It is the end of the day. Recap today in one or two sentences (calories vs target, workouts, water; use the context numbers only) and finish with a warm word of encouragement or one small idea for tomorrow."
      when "low_intake" then "#{'Yesterday the user logged a single small meal: if they eat once a day, that meal has to cover the whole day. ' if LowIntake.on(user, yesterday(user))&.one_meal}Yesterday's log shows very little food. Kindly ask if the log was complete, and if they really ate that little, encourage proper meals today. No guilt, never praise eating little."
      when "after_overshoot" then "Yesterday the user ate well over their target. Fight the 'oh well, too late' effect: no guilt, say today is a fresh start, and use only the Weekly budget numbers from the context (loss week still, or the gentle plan for today). End with one small easy step."
      else "The user logged nothing yesterday. Check in gently."
      end
      response = @llm.complete(system: [ { type: "text", text: Prompts::SYSTEM }, { type: "text", text: "CONTEXT\n#{context}\n\nTASK\n#{Prompts::CHECKIN}\n#{ask}" } ],
                               messages: [ { role: "user", content: "Write the check-in now." } ],
                               model: limiter.limits.coach_model, max_tokens: 1024)
      CoachUsage.record!(user: user, conversation: conversation, purpose: "checkin", model: response.model, usage: response.usage)
      text = response.content.select { |b| b.type == :text }.map(&:text).join.strip
      text.presence || fallback(kind, user)
    rescue StandardError => e
      Rails.logger.warn("Coach check-in generation failed: #{e.class}: #{e.message}")
      fallback(kind, user)
    end

    def yesterday(user) = @now.in_time_zone(ActiveSupport::TimeZone[user.time_zone] || ActiveSupport::TimeZone["UTC"]).to_date - 1

    def fallback(kind, user)
      return Texts.low_intake_one_meal(user.locale) if kind == "low_intake" && LowIntake.on(user, yesterday(user))&.one_meal

      Texts.checkin_fallback(kind, user.locale)
    end
  end
end
