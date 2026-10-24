module Coach
  # Proactive check-ins, run every ~15 minutes by CoachCheckinsJob. Idempotent per user/kind/local day.
  class Checkins
    MISSED_DAY_HOUR = 9
    WEEKLY_HOUR = 18 # Sundays
    MISSED_DAY_COOLDOWN = 3.days

    def initialize(llm: LlmClient.new, notifier: PushNotifier.new, now: Time.current)
      @llm = llm
      @notifier = notifier
      @now = now
    end

    def run
      User.where(coach_checkins_enabled: true).where(id: Device.select(:user_id)).find_each do |user|
        next if user.coach_safety_mode? # no numbers/targets while in wellbeing mode

        kind = due_kind(user)
        deliver(user, kind) if kind
      end
    end

    private

    def due_kind(user)
      local = @now.in_time_zone(ActiveSupport::TimeZone[user.time_zone] || ActiveSupport::TimeZone["UTC"])
      return "weekly" if local.wday.zero? && local.hour == WEEKLY_HOUR
      return "missed_day" if local.hour == MISSED_DAY_HOUR && missed_yesterday?(user, local.to_date)

      nil
    end

    def missed_yesterday?(user, today)
      yesterday = today - 1
      return false if user.meal_logs.exists?(eaten_on: yesterday) || user.workout_logs.done.exists?(performed_on: yesterday)
      return false unless user.meal_logs.between(today - 14, yesterday - 1).exists? # skip users who've already drifted away
      return false if user.coach_checkins.where(kind: "missed_day", local_date: (today - MISSED_DAY_COOLDOWN.in_days.to_i)..).exists?

      true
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
      return fallback(kind) unless limiter.limits.ai_checkins && limiter.budget_left?

      context = ContextBuilder.new(user, conversation: conversation, now: @now).call
      ask = kind == "weekly" ? "It is the end of the week. Recap how the week went and suggest one focus for next week." :
                               "The user logged nothing yesterday. Check in gently."
      response = @llm.complete(system: [ { type: "text", text: Prompts::SYSTEM }, { type: "text", text: "CONTEXT\n#{context}\n\nTASK\n#{Prompts::CHECKIN}\n#{ask}" } ],
                               messages: [ { role: "user", content: "Write the check-in now." } ],
                               model: limiter.limits.coach_model, max_tokens: 1024)
      CoachUsage.record!(user: user, conversation: conversation, purpose: "checkin", model: response.model, usage: response.usage)
      text = response.content.select { |b| b.type == :text }.map(&:text).join.strip
      text.presence || fallback(kind)
    rescue StandardError => e
      Rails.logger.warn("Coach check-in generation failed: #{e.class}: #{e.message}")
      fallback(kind)
    end

    def fallback(kind)
      kind == "weekly" ? "Another week done! Want to look at how it went and pick one focus for next week?" :
                         "No pressure about yesterday. Want a quick, easy win today, like a 10-minute walk or logging your next meal?"
    end
  end
end
