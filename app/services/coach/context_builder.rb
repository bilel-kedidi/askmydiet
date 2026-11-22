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
      else
        lines.concat(numbers(local.to_date))
      end

      lines << "Earlier conversation summary: #{@conversation.summary}" if @conversation&.summary.present?
      lines.join("\n")
    end

    private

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
      lines << intake_line(today)
      lines << recent_meals_line(today)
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
