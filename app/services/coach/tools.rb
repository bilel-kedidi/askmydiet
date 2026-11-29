module Coach
  # Tool definitions sent to Claude, and their server-side execution.
  # Every tool acts only on the authenticated user passed to #execute.
  # The app reloads only what a reply's tools changed: when a tool starts changing something new, update
  # mobile/src/api/coachRefresh.ts.
  class Tools
    DATE = { type: "string", description: "YYYY-MM-DD in the user's local time zone. Defaults to today." }.freeze

    DEFINITIONS = [
      {
        name: "log_meal",
        description: "Log a meal or snack the user says they ate. Only use for food the user actually reported. Always estimate protein, carbs and fat in grams too: the dashboard shows them. " \
                     "For a food in \"Remembered foods\" pass its saved_food_id and the portions eaten: the app then uses the remembered values (calories and macros are taken from it) and counts the portions down.",
        input_schema: {
          type: "object",
          properties: {
            name: { type: "string", description: "What was eaten" },
            saved_food_id: { type: "string", description: "id of a remembered food from the context, when the meal is (only) that food" },
            portions: { type: "number", description: "With saved_food_id: servings eaten, e.g. 2 brownies = 2, 150 g of a 300 g pot = 0.5. Defaults to 1." },
            repeat: { type: "boolean", description: "true when the user says they ate the same thing AGAIN today (another portion), so it is not taken for a duplicate" },
            calories: { type: "integer", description: "kcal; estimate if unknown" },
            protein_g: { type: "number", description: "grams of protein (estimate if unknown)" },
            carbs_g: { type: "number", description: "grams of carbohydrates (estimate if unknown)" },
            fat_g: { type: "number", description: "grams of fat (estimate if unknown)" },
            meal_type: { type: "string", enum: MealLog::MEAL_TYPES },
            date: DATE
          },
          required: %w[name calories protein_g carbs_g fat_g meal_type]
        }
      },
      {
        name: "remember_food",
        description: "Remember a food so the user never has to give its values again: a local or packaged product with its label values " \
                     "(\"Yopro, 300 g pot: 24 g protein\"), a home-made batch (\"I baked brownies, 8 pieces\"), or a dish they eat often with known values. " \
                     "Values are for ONE serving (say what a serving is). Remembering a name that already exists updates it (a new batch, corrected values). " \
                     "The user sees and edits these in My foods. It logs nothing: if they ate some now, call log_meal next with the saved_food_id it returns.",
        input_schema: {
          type: "object",
          properties: {
            name: { type: "string", description: "The name the user uses for it, in their words (e.g. 'Yopro', 'Home brownies')" },
            serving: { type: "string", description: "What one serving is, e.g. '1 piece', '300 g pot', '1 bowl'" },
            calories: { type: "integer", description: "kcal per serving (from the label or the user; estimate only what they did not give)" },
            protein_g: { type: "number", description: "grams of protein per serving" },
            carbs_g: { type: "number", description: "grams of carbohydrates per serving" },
            fat_g: { type: "number", description: "grams of fat per serving" },
            portions: { type: "number", description: "For a batch only: how many servings it has now, INCLUDING any the user is eating in this message " \
                                                     "(you log those next with log_meal, which counts them down). Leave out for a product they buy again and again. 0 when the rest is gone." },
            until: { type: "string", description: "YYYY-MM-DD, last day to remember it (when the batch will be gone or go off). Only when the user gives a time." },
            saved_food_id: { type: "string", description: "To update a remembered food under a new name; otherwise leave out" }
          },
          required: %w[name calories]
        }
      },
      {
        name: "forget_food",
        description: "Remove a remembered food when the user asks you to forget it or says they will not eat it again.",
        input_schema: { type: "object", properties: { saved_food_id: { type: "string" } }, required: %w[saved_food_id] }
      },
      {
        name: "log_workout",
        description: "Log a workout the user did, or one they explicitly skipped (status skipped).",
        input_schema: {
          type: "object",
          properties: {
            workout_type: { type: "string", description: "e.g. run, walk, strength" },
            duration_min: { type: "integer" },
            calories_burned: { type: "integer", description: "kcal burned, when the user says how many (do not guess)" },
            status: { type: "string", enum: WorkoutLog::STATUSES },
            date: DATE
          },
          required: %w[workout_type]
        }
      },
      {
        name: "log_weight",
        description: "Log a weigh-in in kg. One per day; fails if one exists for that date.",
        input_schema: {
          type: "object",
          properties: { weight_kg: { type: "number" }, date: DATE },
          required: %w[weight_kg]
        }
      },
      {
        name: "log_water",
        description: "Log water the user says they drank, in millilitres (a glass is about 250 ml, a bottle 500 ml).",
        input_schema: { type: "object", properties: { amount_ml: { type: "integer" }, date: DATE }, required: %w[amount_ml] }
      },
      {
        name: "get_today_summary",
        description: "Calories eaten vs target, workouts, streak, and today's meals.",
        input_schema: { type: "object", properties: {} }
      },
      {
        name: "get_week_summary",
        description: "Monday-Sunday summary: calories per day, averages, workouts done/skipped, weight change.",
        input_schema: { type: "object", properties: { week_of: { type: "string", description: "Any date inside the week; defaults to this week." } } }
      },
      {
        name: "propose_plan_change",
        description: "Suggest changes to the user's plan or daily calorie target. NOTHING is saved until the user confirms in the app. " \
                     "Use plan_item ids from the context. Calorie targets below the safety floor are rejected.",
        input_schema: {
          type: "object",
          properties: {
            summary: { type: "string", description: "One sentence the user will read, e.g. 'Swap Thursday's run for a 20-min walk'" },
            changes: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  action: { type: "string", enum: PlanChangeProposal::ACTIONS },
                  plan_item_id: { type: "string", description: "Required for update/remove" },
                  fields: {
                    type: "object",
                    description: "For add/update: any of #{PlanChangeProposal::PLAN_FIELDS.join(', ')} (days_of_week uses 0=Sunday..6=Saturday, time_of_day 'HH:MM')"
                  },
                  calories: { type: "integer", description: "For set_calorie_target" }
                },
                required: %w[action]
              }
            }
          },
          required: %w[summary changes]
        }
      },
      {
        name: "save_recipe",
        description: "Show a full recipe as a card in the chat and keep it in the user's recipe list. Use it whenever you give a recipe " \
                     "(the user asks for one, or you propose a dish to cook), instead of writing the ingredients and steps in your message. " \
                     "Then reply with one or two short sentences (calories per serving, a tip): do not repeat the recipe.",
        input_schema: {
          type: "object",
          properties: {
            title: { type: "string", description: "Short recipe name" },
            emoji: { type: "string", description: "One emoji that fits the dish, shown on the card (e.g. a cake for tiramisu)" },
            servings: { type: "integer", description: "How many servings the quantities make" },
            calories_per_serving: { type: "integer", description: "kcal per serving (estimate)" },
            protein_g_per_serving: { type: "integer", description: "grams of protein per serving (estimate, optional)" },
            ingredients: { type: "array", items: { type: "string" }, description: "One per entry with its quantity, e.g. '2 eggs'" },
            steps: { type: "array", items: { type: "string" }, description: "Short preparation steps in order" }
          },
          required: %w[title servings ingredients steps]
        }
      },
      {
        name: "set_reminder",
        description: "Set a daily push reminder when the user asks to be reminded (to work out, eat, drink water, weigh in). " \
                     "Ask for the time if they did not give one. Saved immediately; the user can change it in the app settings.",
        input_schema: {
          type: "object",
          properties: {
            kind: { type: "string", enum: Reminder::KINDS },
            time: { type: "string", description: "HH:MM, 24-hour, the user's local time" },
            days_of_week: { type: "array", items: { type: "integer" }, description: "0=Sunday..6=Saturday; defaults to every day" },
            title: { type: "string", description: "Optional short notification text in the user's language" }
          },
          required: %w[kind time]
        }
      },
      {
        name: "flag_wellbeing_concern",
        description: "Call when the user shows signs of disordered eating (heavy restriction, purging, binge/guilt cycles, body hatred) or emotional distress. " \
                     "The app then switches to wellbeing mode. After calling it, reply with care and no numbers.",
        input_schema: { type: "object", properties: { reason: { type: "string" } }, required: %w[reason] }
      }
    ].freeze

    Result = Struct.new(:payload, :event, :error, :proposal, :recipe, keyword_init: true)

    def initialize(user)
      @user = user
    end

    # Summaries the app shows ("Logged water: 250 ml") are worded in the user's language.
    def execute(name, input) = I18n.with_locale(@user.locale) { run(name, input) }

    def run(name, input)
      input = input.to_h.deep_stringify_keys if input.respond_to?(:to_h)
      return error("Tool input must be a JSON object") unless input.is_a?(Hash)
      case name
      when "log_meal" then log_meal(input)
      when "remember_food" then remember_food(input)
      when "forget_food" then forget_food(input)
      when "log_workout" then log_workout(input)
      when "log_weight" then log_weight(input)
      when "log_water" then log_water(input)
      when "get_today_summary" then today_summary
      when "get_week_summary" then week_summary(input)
      when "propose_plan_change" then propose(input)
      when "save_recipe" then save_recipe(input)
      when "set_reminder" then set_reminder(input)
      when "flag_wellbeing_concern" then flag(input)
      else error("Unknown tool #{name}")
      end
    rescue ActiveRecord::RecordInvalid => e
      error(e.record.errors.full_messages.to_sentence)
    rescue Date::Error
      error("Invalid date; use YYYY-MM-DD")
    end
    private :run

    private

    def log_meal(input)
      day = date(input)
      food = nil
      if input["saved_food_id"].present?
        food = @user.saved_foods.find_by(id: input["saved_food_id"])
        return error("Unknown saved_food_id; use an id from \"Remembered foods\" in the context, or log without it") unless food

        input = input.merge(remembered_values(food, input["portions"]))
        input["name"] = food.name if input["name"].blank?
      end
      unless input["repeat"] == true
        dup = @user.meal_logs.find_by(eaten_on: day, calories: input["calories"], name: input["name"].to_s.strip)
        return ok({ logged: "already_logged", id: dup.id, date: dup.eaten_on, note: "This meal is already logged; nothing was added. If the user ate it again, call log_meal with repeat: true." }, nil) if dup
      end

      was_finished = food&.finished?
      meal = @user.meal_logs.create!(name: input["name"], calories: input["calories"], meal_type: input["meal_type"], eaten_on: day,
                                    protein_g: input["protein_g"], carbs_g: input["carbs_g"], fat_g: input["fat_g"],
                                    saved_food: food, portions: food && input["portions"])
      payload = { logged: "meal", id: meal.id, date: meal.eaten_on, calories: meal.calories, protein_g: meal.protein_g&.to_f }
      summary = I18n.t("server.tools.meal", type: I18n.t("server.meal_types.#{meal.meal_type}", default: meal.meal_type), name: meal.name, kcal: meal.calories)
      if food&.portions_total
        left = food.reload.portions_left
        payload[:portions_left] = number(left)
        payload[:note] = "The records said this batch was already finished; ask if there is more left and update it with remember_food." if was_finished
        summary += I18n.t("server.tools.portions_left", n: number(left))
      end
      over = WeeklyBudget.new(@user, date: day).call if day == @user.today
      if over && over[:status] != "on_track"
        payload[:week_budget] = over.except(:days, :from, :to)
      end
      ok(payload, summary)
    end

    # The remembered food's values times the portions eaten; these win over the model's own estimate.
    def remembered_values(food, portions)
      n = portions.present? ? BigDecimal(portions.to_s, exception: false) : 1
      n = 1 unless n&.positive?
      values = { "portions" => n, "calories" => (food.calories * n).round }
      %w[protein_g carbs_g fat_g].each { |k| values[k] = food[k] && (food[k] * n).round(1) }
      values
    end

    def remember_food(input)
      food = input["saved_food_id"].present? ? @user.saved_foods.find_by(id: input["saved_food_id"]) : @user.saved_foods.find_by_name(input["name"])
      return error("Unknown saved_food_id") if input["saved_food_id"].present? && food.nil?

      food ||= @user.saved_foods.new
      created = food.new_record?
      attrs = input.slice("name", "serving", "calories", "protein_g", "carbs_g", "fat_g")
      attrs["expires_on"] = input["until"].present? ? Date.iso8601(input["until"]) : nil if input.key?("until")
      attrs["expires_on"] = nil if !input.key?("until") && food.expired?
      food.assign_attributes(attrs)
      food.portions_left = input["portions"] if input.key?("portions")
      food.save!

      payload = { remembered: created ? "new" : "updated", saved_food_id: food.id, portions_left: food.portions_left && number(food.portions_left), until: food.expires_on }.compact
      ok(payload.merge(note: "If the user ate some now, call log_meal with this saved_food_id. Tell them in a few words that you will remember it."), I18n.t("server.tools.remembered", name: food.name, kcal: food.calories))
    end

    def forget_food(input)
      food = @user.saved_foods.find_by(id: input["saved_food_id"])
      return error("Unknown saved_food_id") unless food

      food.destroy!
      ok({ forgotten: food.id }, I18n.t("server.tools.forgotten", name: food.name))
    end

    def number(value) = value.to_f == value.to_i ? value.to_i : value.to_f.round(2)

    def log_workout(input)
      w = @user.workout_logs.create!(workout_type: input["workout_type"], duration_min: input["duration_min"],
                                     calories_burned: input["calories_burned"], status: input["status"] || "done", performed_on: date(input))
      ok({ logged: "workout", id: w.id }, w.status == "skipped" ? I18n.t("server.tools.workout_skipped", type: w.workout_type) : "#{I18n.t("server.tools.workout", type: w.workout_type)}#{I18n.t("server.tools.workout_duration", min: w.duration_min) if w.duration_min}")
    end

    def log_weight(input)
      previous = @user.weigh_ins.where(measured_on: ...date(input)).order(measured_on: :desc).first
      w = @user.weigh_ins.create!(weight_kg: input["weight_kg"], measured_on: date(input))
      extra = { previous_kg: previous&.weight_kg&.to_f, change_kg: previous && (w.weight_kg.to_f - previous.weight_kg.to_f).round(1), progress: WeightTrend.new(@user, today: w.measured_on).sentence }.compact
      ok({ logged: "weigh_in", id: w.id }.merge(extra), I18n.t("server.tools.weight", kg: w.weight_kg.to_f))
    end

    def log_water(input)
      w = @user.water_logs.create!(amount_ml: input["amount_ml"], logged_on: date(input))
      ok({ logged: "water", id: w.id }, I18n.t("server.tools.water", ml: w.amount_ml))
    end

    def today_summary
      today = @user.today
      data = DashboardSummary.new(@user, date: today).today
      meals = @user.meal_logs.where(eaten_on: today).order(:logged_at).map { |m| { name: m.name, kcal: m.calories, type: m.meal_type } }
      ok(data.merge(meals: meals), nil)
    end

    def week_summary(input)
      week_of = input["week_of"].present? ? Date.iso8601(input["week_of"]) : @user.today
      ok(WeeklySummary.new(@user, week_of: week_of).call, nil)
    end

    def propose(input)
      proposal = @user.plan_change_proposals.build(summary: input["summary"].to_s, payload: input["changes"])
      return error(proposal.errors.full_messages.to_sentence) unless proposal.save

      Result.new(payload: { ok: true, proposal_id: proposal.id, status: "pending_user_confirmation",
                            note: "Not saved yet. Tell the user it is a suggestion they can accept in the app." },
                 event: { name: "propose_plan_change", summary: proposal.summary, proposal_id: proposal.id }, proposal: proposal)
    end

    def save_recipe(input)
      recipe = @user.recipes.build(title: input["title"].to_s, emoji: input["emoji"], servings: input["servings"] || 1, calories_per_serving: input["calories_per_serving"],
                                   protein_g_per_serving: input["protein_g_per_serving"], ingredients: input["ingredients"], steps: input["steps"])
      return error(recipe.errors.full_messages.to_sentence) unless recipe.save

      Result.new(payload: { ok: true, recipe_id: recipe.id, note: "The recipe is shown to the user as a card. Do not repeat it in your reply." },
                 event: { name: "save_recipe", summary: I18n.t("server.tools.recipe", name: recipe.title), recipe_id: recipe.id }, recipe: recipe)
    end

    MAX_REMINDERS = 20

    def set_reminder(input)
      time = Time.zone.parse("2000-01-01 #{input['time']}")
      return error("Invalid time; use HH:MM") unless input["time"].to_s.match?(/\A\d{1,2}:\d{2}\z/) && time

      days = Array(input["days_of_week"]).map(&:to_i).uniq.presence || (0..6).to_a
      reminder = @user.reminders.find_or_initialize_by(kind: input["kind"], local_time: time.strftime("%H:%M"))
      return error("Too many reminders; ask the user to remove one in settings") if reminder.new_record? && @user.reminders.count >= MAX_REMINDERS

      reminder.assign_attributes(days_of_week: days, title: input["title"].presence, enabled: true)
      reminder.save!
      ok({ reminder_id: reminder.id }, I18n.t("server.tools.reminder", title: reminder.title.presence || reminder.default_title, time: time.strftime("%H:%M")))
    end

    def flag(input)
      @user.enter_coach_safety_mode!
      Result.new(payload: { ok: true, instruction: "Wellbeing mode is now on. Reply with warmth, no numbers, targets or plans; encourage professional support." },
                 event: { name: "flag_wellbeing_concern", summary: input["reason"].to_s.first(200) })
    end

    def date(input) = input["date"].present? ? Date.iso8601(input["date"]) : @user.today

    def ok(payload, summary)
      Result.new(payload: { ok: true }.merge(payload), event: summary && { name: nil, summary: summary })
    end

    def error(message)
      Result.new(payload: { ok: false, error: message }, error: message)
    end
  end
end
