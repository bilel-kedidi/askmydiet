module Coach
  # Compact, deterministic per-request summary of the user (instead of dumping history).
  class ContextBuilder
    def initialize(user, conversation: nil, now: Time.current, reply_language: nil)
      @user = user
      @reply_language = reply_language
      @conversation = conversation
      @now = now
    end

    def call
      local = @now.in_time_zone(ActiveSupport::TimeZone[@user.time_zone] || ActiveSupport::TimeZone["UTC"])
      lines = [ "Now: #{local.strftime('%A %Y-%m-%d %H:%M')} (#{@user.time_zone})." ]
      lines << "User: #{@user.name.presence || 'unnamed'}."
      lines << language_line
      lines << "Preferred units: #{@user.unit_system == 'imperial' ? 'imperial (lb, ft/in, fl oz); data below is in kg/cm/ml, convert when you speak to the user' : 'metric (kg, cm, ml)'}."

      if @user.coach_safety_mode?
        lines << "Wellbeing mode is active for this user: no numbers, targets or plans."
        lines << wellbeing_facts(local)
        if (low = LowIntake.on(@user, local.to_date - 1))
          lines << "Yesterday's log shows very little food#{', in a single meal' if low.one_meal}. Gently encourage #{low.one_meal ? 'a full meal that covers the day, or more meals' : 'regular, nourishing meals'} today, without numbers."
        end
      else
        lines.concat(numbers(local.to_date))
        lines << app_limits_line
      end

      lines << "Earlier conversation summary: #{@conversation.summary}" if @conversation&.summary.present?
      lines.join("\n")
    end

    private

    PAUSED_IN_WELLBEING = "calorie and macro targets, the weekly budget, AI meal photo estimates, the recipe catalog, " \
                          "the step goal, activity-level suggestions and proactive check-ins. Limited: fasts stop at " \
                          "#{Fast::WELLBEING_MAX_HOURS} hours, and the plan can't be made stricter (no lower calorie target, " \
                          "lower target weight, earlier target date or switch to weight loss)"

    # So the coach can answer "why is this paused?" plainly instead of guessing.
    def wellbeing_facts(local)
      ends = @user.coach_safety_until.in_time_zone(local.time_zone)
      "Wellbeing mode facts (you may share them when asked): it turned on #{long_date(ends - User::SAFETY_MODE_DURATION)} after a message that sounded like " \
        "the user was going through a hard time; it is an automatic, temporary safety measure, not a judgement. It ends on its own on #{long_date(ends)} (write the date the way people do in the user's language). " \
        "Paused until then: #{PAUSED_IN_WELLBEING}. Still available: logging meals, water, weight and workouts, challenges, short fasts, and talking with you. " \
        "There is no switch in the app to end it early; if they want it lifted sooner they can email #{SUPPORT_EMAIL}. Never promise it will be lifted."
    end

    SUPPORT_EMAIL = "support@askmydiet.com"

    def long_date(time) = time.strftime("%A %-d %B %Y")

    # What the app limits or keeps for Premium, so the coach can explain a blocked feature instead of guessing.
    def app_limits_line
      limiter = RateLimiter.new(@user, now: @now)
      l = limiter.limits
      s = limiter.status
      plan = if l.trial then "Premium trial" elsif l.premium? then "Premium" else "Free" end
      line = "App limits: plan #{plan}. Coach messages today #{s[:messages_today]} of #{l.coach_messages_per_day}; AI meal estimates today " \
             "#{s[:estimates_today]} of #{l.estimates_per_day} (both reset at midnight local time)."
      line += " Fasting plans 18:6, 20:4, OMAD and custom lengths are Premium only; 12:12, 14:10 and 16:8 are free." unless l.premium?
      line += " Steps, the step goal and the steps challenge need Apple Health or Health Connect connected (Settings > Health data); not connected." unless @user.health_connected?
      line + " Challenges: one at a time. Plan changes you suggest only apply after the user accepts them in the app. " \
             "If asked about something not listed here, say you are not sure rather than guessing; for account or billing problems: #{SUPPORT_EMAIL}."
    end

    def low_intake_line(today)
      low = LowIntake.on(@user, today - 1) or return

      meal = low.one_meal ? " in a single meal (they may eat once a day, with or without the OMAD timer: that one meal has to cover the whole day)" : ""
      "LOW INTAKE: yesterday's log totals #{low.kcal} kcal#{meal}, under #{Profile::LOW_INTAKE_KCAL}. Follow EATING TOO LITTLE."
    end

    # Weaker models ignore a general "answer in the user's language" rule, so when the message's language is clear it is named.
    def language_line
      return "Language: the user's latest message is in #{Texts.language_name(@reply_language)}. Reply in #{Texts.language_name(@reply_language)}." if @reply_language

      "Language: reply in the language of the user's latest message; if unsure, reply in #{Texts.language_name(@user.locale)}."
    end

    def numbers(today)
      lines = []
      profile = @user.profile
      lines << profile_line(profile, today)

      dash = DashboardSummary.new(@user, date: today)
      summary = dash.today
      cal = summary[:calories]
      lines << "Today so far: #{cal[:consumed]} kcal eaten#{" of #{cal[:target]}" if cal[:target]}, #{summary[:workouts_done]} workout(s) done. Water: #{summary[:water][:consumed_ml]} of #{summary[:water][:target_ml]} ml. Logging streak: #{summary[:streak_days]} day(s)."

      lines << macros_line(summary[:macros])
      lines << workout_line(summary[:workouts_done])
      lines << plan_line(today)
      lines << week_line(today)
      lines << low_intake_line(today)
      lines << budget_line(today)
      lines << intake_line(today)
      lines << recent_meals_line(today)
      lines << remembered_foods_line(today)
      lines << recipes_line
      lines << reminders_line
      lines << weight_line
      lines << WeightTrend.new(@user, today: today).sentence
      lines << activity_line(today)
      lines << pending_line
      lines.compact
    end

    def profile_line(profile, today)
      parts = []
      parts << "#{profile.age(on: today)}y" if profile.birth_date
      parts << profile.sex if profile.sex
      parts << "#{profile.height_cm.to_f} cm" if profile.height_cm
      parts << "activity #{profile.activity_level}" if profile.activity_level
      goal = case profile.goal_type
      when "maintain" then "Goal: maintain weight around #{profile.start_weight_kg&.to_f} kg." if profile.start_weight_kg
      else
               if profile.start_weight_kg && profile.target_weight_kg
                 verb = profile.goal_type == "gain" ? "Gain" : "Lose"
                 "Goal: #{verb} weight, #{profile.start_weight_kg.to_f} -> #{profile.target_weight_kg.to_f} kg#{" by #{profile.target_date}" if profile.target_date}."
               end
      end
      target = profile.daily_calorie_target ? "Daily target #{profile.daily_calorie_target} kcal (hard floor #{Profile::CALORIE_FLOOR})." : nil
      "Profile: #{parts.join(', ')}. #{[ goal, target ].compact.join(' ')}".strip
    end

    # Today's macros against the guide, with what is still missing, so the coach can say "you are short on protein".
    def macros_line(macros)
      t = macros && macros[:targets]
      return unless t && macros[:meals_total].to_i.positive?

      parts = { protein_g: "protein", carbs_g: "carbs", fat_g: "fat" }.map do |key, label|
        eaten = macros[key].to_f.round
        left = t[key] - eaten
        "#{label} #{eaten} of ~#{t[key]} g (#{left.positive? ? "#{left} g still missing" : 'reached'})"
      end
      partial = macros[:meals_without_macros].to_i.positive? ? " #{macros[:meals_without_macros]} meal(s) have no macros, so these totals are partial." : ""
      "Macros today vs guide: #{parts.join('; ')}.#{partial}"
    end

    def workout_line(done)
      done.to_i.zero? ? "Workout today: NONE logged yet." : nil
    end

    def plan_line(today)
      items = @user.plan_items.active.on_weekday(today.wday).order(:time_of_day)
      return "Plan today: nothing scheduled." if items.empty?

      meals = @user.meal_logs.where(eaten_on: today, plan_item_id: items.map(&:id)).pluck(:plan_item_id).to_set
      works = @user.workout_logs.where(performed_on: today, plan_item_id: items.map(&:id)).pluck(:plan_item_id).to_set
      entries = items.map do |i|
        done = i.kind == "meal" ? meals.include?(i.id) : works.include?(i.id)
        "#{i.time_of_day&.strftime('%H:%M')} #{i.title}#{" ~#{i.target_calories} kcal" if i.target_calories}#{" #{i.target_duration_min} min" if i.target_duration_min} [#{done ? 'logged' : 'pending'}, id #{i.id}]"
      end
      "Plan today: #{entries.join('; ')}."
    end

    def week_line(today)
      week = WeeklySummary.new(@user, week_of: today).call
      days = week[:days].map { |d| "#{d[:date].strftime('%a')} #{d[:calories]}" }.join(", ")
      "This week (kcal/day): #{days}. Days logged #{week[:days_logged]}, workouts done #{week[:workouts_done]}, skipped #{week[:workouts_skipped]}."
    end

    # The week as one budget, so the coach can answer an overshoot with real numbers and a gentle plan.
    def budget_line(today)
      b = WeeklyBudget.new(@user, date: today).call
      return unless b

      line = "Weekly budget: #{b[:weekly_budget]} kcal (#{b[:daily_target]} x 7), #{b[:remaining_kcal]} left for the week. Status: #{b[:status]}."
      line += " Today is #{b[:today_over_kcal]} kcal over the daily target." if b[:today_over_kcal].positive?
      line += " Week is #{b[:week_over_kcal]} kcal over pace." if b[:week_over_kcal].positive?
      if b[:adjusted_target]
        line += " Gentle recovery plan (already shown in the app, temporary): #{b[:adjusted_target]} kcal a day for #{b[:plan_days]} day(s) (-#{b[:daily_cut]})."
        line += " #{b[:leftover_kcal]} kcal do not fit and are simply let go." if b[:leftover_kcal].positive?
      end
      if b[:balance_kcal]
        line += b[:balance_kcal].positive? ? " Estimated: the week still ends about #{b[:balance_kcal]} kcal UNDER what they burn, so it is still a loss week." : " Estimated: the week ends about #{-b[:balance_kcal]} kcal over what they burn."
      end
      line += " Light snack ideas if still hungry: #{b[:light_snacks].map { |s| "#{s[:key].tr('_', ' ')} ~#{s[:kcal]} kcal" }.join(', ')}." if b[:light_snacks].any?
      line
    end

    # Last week's eating, so advice can build on it ("protein has been low, make the next plate a protein one").
    def intake_line(today)
      i = NutritionInsights.new(@user, date: today).call
      return unless i[:enough]

      line = "Intake, last 7 days (#{i[:days]} days with macros): avg protein #{i[:avg][:protein_g]} g, carbs #{i[:avg][:carbs_g]} g, fat #{i[:avg][:fat_g]} g a day (fat #{i[:fat_share_pct]}% of macro calories)."
      line += " Rough protein guide #{i[:protein_target_g]} g/day: #{i[:protein_low] ? 'BELOW it' : 'on track'}." if i[:protein_target_g]
      line += " Most frequent meals: #{i[:frequent_meals].join(', ')}." if i[:frequent_meals].any?
      line
    end

    # Every meal already logged, grouped by date, so the coach never logs again what the app already has.
    def recent_meals_line(today)
      logs = @user.meal_logs.between(today - 6, today).order(eaten_on: :desc, created_at: :asc).limit(60)
      return "Meals already logged (last 7 days): none. Today (#{today}) has no meal logged yet." if logs.empty?

      by_day = logs.group_by(&:eaten_on).map do |day, meals|
        label = day == today ? "TODAY #{day}" : "#{day.strftime('%a')} #{day}"
        "#{label}: #{meals.map { |m| "#{m.name} (#{m.calories} kcal)" }.join(', ')}"
      end
      "Meals ALREADY LOGGED in the app, by date (never log these again; they are history, not new meals): #{by_day.join(' | ')}."
    end

    MAX_REMEMBERED = 40

    # The user's own foods ("My foods") with their values, so "I had a Yopro" needs no numbers and batches count down.
    def remembered_foods_line(today)
      foods = @user.saved_foods.with_portions_eaten.order(updated_at: :desc).limit(MAX_REMEMBERED * 2).select { |f| f.active?(today) }.first(MAX_REMEMBERED)
      return "Remembered foods: none yet." if foods.empty?

      entries = foods.map do |f|
        macros = { "P" => f.protein_g, "C" => f.carbs_g, "F" => f.fat_g }.filter_map { |k, v| "#{k} #{fmt(v)} g" if v }
        extra = []
        extra << "#{fmt(f.portions_left)} portion(s) left" if f.portions_total
        extra << "until #{f.expires_on}" if f.expires_on
        "#{f.name}#{" (#{f.serving})" if f.serving.present?}: #{f.calories} kcal#{", #{macros.join(', ')}" if macros.any?}#{" [#{extra.join(', ')}]" if extra.any?} (id #{f.id})"
      end
      "Remembered foods (the user's own values per serving; use them, never ask again): #{entries.join('; ')}."
    end

    def fmt(value) = value.to_f == value.to_i ? value.to_i.to_s : value.to_f.round(1).to_s

    def recipes_line
      titles = @user.recipes.order(created_at: :desc).limit(8).pluck(:title)
      titles.empty? ? nil : "Recipes saved with the coach: #{titles.join('; ')}."
    end

    def reminders_line
      rs = @user.reminders.enabled.order(:local_time).limit(10).map { |r| "#{r.kind} #{r.local_time.strftime('%H:%M')}" }
      rs.empty? ? nil : "Reminders already set: #{rs.join(', ')}."
    end

    # Phone activity data goes to the AI provider only when the user opted in (share_activity_with_coach).
    def activity_line(today)
      return unless @user.health_connected? && @user.share_activity_with_coach

      days = @user.daily_activities.between(today - 6, today).where("steps > 0")
      workouts = @user.workout_logs.done.where(source: User::HEALTH_SOURCES, performed_on: (today - 6)..today).count
      return "Phone activity: no data yet." if days.none?

      "Phone activity (last 7 days): avg #{days.average(:steps).to_f.round} steps/day over #{days.count} days, #{workouts} workout(s) from the phone."
    end

    def weight_line
      recent = @user.weigh_ins.order(measured_on: :desc).limit(5).map { |w| "#{w.measured_on} #{w.weight_kg.to_f}" }
      recent.empty? ? "Weigh-ins: none yet." : "Recent weigh-ins (kg): #{recent.join(', ')}."
    end

    def pending_line
      n = @user.plan_change_proposals.pending.count
      n.positive? ? "#{n} plan change proposal(s) already waiting for the user's confirmation." : nil
    end
  end
end
