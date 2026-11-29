require "swagger_helper"

# Source of truth for the generated OpenAPI doc (swagger/v1/swagger.yaml).
# Regenerate with: bundle exec rake rswag:specs:swaggerize
# Behaviour is covered by the other request specs; these only assert the contract.
RSpec.describe "API v1 docs", type: :request do
  let(:user) { create(:user) }
  let(:Authorization) { "Bearer #{Session.issue_for(user).last}" }

  def self.ref(name) = { "$ref" => "#/components/schemas/#{name}" }

  def self.collection(name)
    { type: :object, required: %w[data], properties: { data: { type: :array, items: ref(name) } } }
  end

  def self.range_params
    parameter name: :from, in: :query, type: :string, format: :date, required: false, description: "Defaults to 30 days before `to`"
    parameter name: :to, in: :query, type: :string, format: :date, required: false, description: "Defaults to the user's today"
  end

  path "/api/v1/app_version" do
    get "Minimum and latest app version for a platform (no sign-in needed)" do
      tags "App"
      produces "application/json"
      parameter name: :platform, in: :query, type: :string, required: true, description: "ios or android"

      response "200", "versions" do
        let(:platform) { "ios" }
        schema type: :object, required: %w[platform min_supported latest store_url],
               properties: { platform: { type: :string }, min_supported: { type: :string, example: "1.0.0" }, latest: { type: :string, example: "1.2.0" }, store_url: { type: :string } }
        run_test!
      end

      response "400", "unknown platform" do
        let(:platform) { "windows" }
        run_test!
      end
    end
  end

  path "/api/v1/auth/google" do
    post "Sign in or sign up with a Google ID token" do
      tags "Auth"
      description "The only way to authenticate the mobile app. Creates the account on first use (start of the free trial when `device_id` has not had one) and links an existing account with the same email."
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, schema: {
        type: :object, required: %w[id_token],
        properties: { id_token: { type: :string }, device_id: { type: :string }, device_name: { type: :string }, name: { type: :string },
                      time_zone: { type: :string, example: "Europe/Paris" }, unit_system: { type: :string }, locale: { type: :string, example: "fr-FR", description: "Device language; unsupported ones become en" } }
      }

      response "200", "signed in" do
        schema ref(:auth_response)
        before { allow(GoogleIdToken).to receive(:verify).and_return(GoogleIdToken::Identity.new(sub: "s1", email: user.email, name: "X")) }
        let(:body) { { id_token: "tok" } }
        run_test!
      end

      response "401", "invalid token" do
        schema ref(:error)
        before { allow(GoogleIdToken).to receive(:verify).and_raise(GoogleIdToken::Invalid) }
        let(:body) { { id_token: "bad" } }
        run_test!
      end
    end
  end

  path "/api/v1/auth/logout" do
    delete "Log out (revokes this token)" do
      tags "Auth"
      security [ { bearer: [] } ]
      response("204", "no content") { run_test! }
    end
  end

  path "/api/v1/account" do
    get "Current user" do
      tags "Account"
      security [ { bearer: [] } ]
      produces "application/json"
      response("200", "ok") { schema ref(:user); run_test! }
    end

    delete "Delete account and all data" do
      tags "Account"
      security [ { bearer: [] } ]
      response("204", "no content") { run_test! }
    end
  end

  path "/api/v1/profile" do
    get "Profile and goal" do
      tags "Profile"
      security [ { bearer: [] } ]
      produces "application/json"
      response("200", "ok") { schema ref(:profile); run_test! }
    end

    patch "Update profile. Calorie target >= floor; target BMI >= 18.5; pace <= 1 kg/week" do
      tags "Profile"
      security [ { bearer: [] } ]
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, schema: { type: :object, properties: { profile: ref(:profile) } }
      response "200", "ok" do
        schema ref(:profile)
        let(:body) { { profile: { sex: "female", daily_calorie_target: 1800 } } }
        run_test!
      end
      response "422", "validation failed" do
        schema ref(:error)
        let(:body) { { profile: { daily_calorie_target: 500 } } }
        run_test!
      end
    end
  end

  path "/api/v1/profile/goal_preview" do
    post "Preview a target weight, daily calories and target date per pace (saves nothing)" do
      tags "Profile"
      description "Used by onboarding, before the account exists (no sign-in needed; rate limited per IP). With only height and weight it returns a suggested target; once sex, birth_date and activity_level are given it also returns `paces`."
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, schema: { type: :object, required: %w[height_cm weight_kg], properties: {
        goal_type: { type: :string, enum: Profile::GOAL_TYPES, default: "lose" },
        height_cm: { type: :number }, weight_kg: { type: :number }, sex: { type: :string, enum: Profile::SEXES }, birth_date: { type: :string, format: :date },
        activity_level: { type: :string, enum: Profile::ACTIVITY_LEVELS }, target_weight_kg: { type: :number }
      } }
      response "200", "preview" do
        schema type: :object, properties: {
          goal_type: { type: :string, enum: Profile::GOAL_TYPES }, goal_recommended: { type: :boolean },
          target_options: { type: :array, items: { type: :object, properties: { label: { type: :string }, weight_kg: { type: :number } } } },
          bmi: { type: :number }, bmi_category: { type: :string, enum: %w[underweight healthy overweight obese] },
          healthy_weight_range_kg: { type: :array, items: { type: :number } }, loss_recommended: { type: :boolean },
          suggested_target_kg: { type: :number }, target_weight_kg: { type: :number }, target_error: { type: :string, nullable: true },
          kg_to_change: { type: :number, description: "Magnitude of the change (positive)" }, recommended_pace_kg_per_week: { type: :number },
          estimated_date_at_recommended_pace: { type: :string, format: :date, nullable: true },
          warnings: { type: :array, items: { type: :string } },
          paces: { type: :array, items: { type: :object, properties: {
            weekly_kg: { type: :number, description: "Pace magnitude in kg/week; 0 when maintaining" }, daily_calories: { type: :integer }, floor_applied: { type: :boolean },
            effective_weekly_kg: { type: :number }, weeks: { type: :integer, nullable: true }, target_date: { type: :string, format: :date, nullable: true },
            recommended: { type: :boolean }, caution: { type: :string, nullable: true }
          } } }
        }
        let(:body) { { height_cm: 178, weight_kg: 90, sex: "male", birth_date: "1990-05-01", activity_level: "moderate", target_weight_kg: 80 } }
        run_test!
      end
      response "422", "validation failed" do
        schema ref(:error)
        let(:body) { { height_cm: 10, weight_kg: 90 } }
        run_test!
      end
    end
  end

  path "/api/v1/profile/calorie_suggestion" do
    post "Preview a daily calorie target (not saved)" do
      tags "Profile"
      security [ { bearer: [] } ]
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, required: false, schema: { type: :object, properties: { weekly_kg: { type: :number, maximum: 1.0, default: 0.5 } } }

      response "200", "suggestion" do
        schema type: :object, properties: { bmr: { type: :integer }, tdee: { type: :integer }, daily_deficit: { type: :integer },
                                            suggested: { type: :integer }, floor_applied: { type: :boolean }, calorie_floor: { type: :integer } }
        let(:body) { { weekly_kg: 0.5 } }
        before { user.profile.update!(sex: "male", height_cm: 178, activity_level: "moderate", start_weight_kg: 85, birth_date: "1990-01-01") }
        run_test!
      end

      response "422", "profile incomplete" do
        schema ref(:error)
        let(:body) { {} }
        run_test!
      end
    end
  end

  path "/api/v1/plan_items" do
    get "List plan items (recurring rules)" do
      tags "Plan"
      security [ { bearer: [] } ]
      produces "application/json"
      response("200", "ok") { schema collection(:plan_item); run_test! }
    end

    post "Create a plan item" do
      tags "Plan"
      security [ { bearer: [] } ]
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, schema: { type: :object, required: %w[plan_item], properties: { plan_item: ref(:plan_item) } }
      response "201", "created" do
        schema ref(:plan_item)
        let(:body) { { plan_item: { kind: "meal", title: "Lunch", time_of_day: "12:30", target_calories: 600 } } }
        run_test!
      end
      response "422", "validation failed" do
        schema ref(:error)
        let(:body) { { plan_item: { kind: "nap", title: "" } } }
        run_test!
      end
    end
  end

  path "/api/v1/plan_items/{id}" do
    parameter name: :id, in: :path, type: :string, format: :uuid
    let(:id) { create(:plan_item, user: user).id }

    get "Show a plan item" do
      tags "Plan"
      security [ { bearer: [] } ]
      produces "application/json"
      response("200", "ok") { schema ref(:plan_item); run_test! }
      response("404", "not found") { schema ref(:error); let(:id) { SecureRandom.uuid }; run_test! }
    end

    patch "Update a plan item" do
      tags "Plan"
      security [ { bearer: [] } ]
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, schema: { type: :object, properties: { plan_item: ref(:plan_item) } }
      response "200", "ok" do
        schema ref(:plan_item)
        let(:body) { { plan_item: { title: "Dinner" } } }
        run_test!
      end
    end

    delete "Delete a plan item (logs are kept, unlinked)" do
      tags "Plan"
      security [ { bearer: [] } ]
      response("204", "no content") { run_test! }
    end
  end

  path "/api/v1/plan" do
    get "A day's plan with log status" do
      tags "Plan"
      security [ { bearer: [] } ]
      produces "application/json"
      parameter name: :date, in: :query, type: :string, format: :date, required: false
      response "200", "ok" do
        schema type: :object, properties: { date: { type: :string, format: :date },
                                            data: { type: :array, items: { allOf: [ ref(:plan_item), { type: :object, properties: { status: { type: :string, enum: %w[pending done skipped] } } } ] } } }
        run_test!
      end
    end
  end

  {
    "meal_logs" => [ "Meal logs", :meal_log, { meal_type: "lunch", name: "Salad", calories: 450 } ],
    "workout_logs" => [ "Workout logs", :workout_log, { workout_type: "run", duration_min: 30 } ],
    "weigh_ins" => [ "Weigh-ins (one per day)", :weigh_in, { weight_kg: 84.2 } ]
  }.each do |plural, (label, schema_name, example)|
    path "/api/v1/#{plural}" do
      get "List #{label.downcase}" do
        tags label
        security [ { bearer: [] } ]
        produces "application/json"
        range_params
        response("200", "ok") { schema collection(schema_name); run_test! }
      end

      post "Create (date defaults to the user's today)" do
        tags label
        security [ { bearer: [] } ]
        consumes "application/json"
        produces "application/json"
        parameter name: :body, in: :body, schema: { type: :object, properties: { schema_name => ref(schema_name) } }
        response "201", "created" do
          schema ref(schema_name)
          let(:body) { { schema_name => example } }
          run_test!
        end
        response "422", "validation failed" do
          schema ref(:error)
          let(:body) { { schema_name => { weight_kg: -1, meal_type: "x", workout_type: "", calories: -1 } } }
          run_test!
        end
      end
    end

    path "/api/v1/#{plural}/{id}" do
      parameter name: :id, in: :path, type: :string, format: :uuid
      let(:id) { create(schema_name, user: user).id }

      get "Show" do
        tags label
        security [ { bearer: [] } ]
        produces "application/json"
        response("200", "ok") { schema ref(schema_name); run_test! }
      end

      patch "Update" do
        tags label
        security [ { bearer: [] } ]
        consumes "application/json"
        produces "application/json"
        parameter name: :body, in: :body, schema: { type: :object, properties: { schema_name => ref(schema_name) } }
        response "200", "ok" do
          schema ref(schema_name)
          let(:body) { { schema_name => example } }
          run_test!
        end
      end

      delete "Delete" do
        tags label
        security [ { bearer: [] } ]
        response("204", "no content") { run_test! }
      end
    end
  end

  path "/api/v1/meal_estimates" do
    post "Estimate a meal's calories from a photo and/or a description (saves no meal)" do
      tags "Meals"
      description "multipart/form-data with `photo` (JPEG/PNG/WebP, max 5 MB) and/or `description`. Returns an editable estimate; " \
                  "if a photo was sent, `photo_signed_id` can be passed as `meal_log[photo_signed_id]` when saving the meal (valid 1 day, owner only). " \
                  "Errors: 422 `not_food` / `invalid_photo`, 429 `rate_limited`, 503 `estimate_unavailable` (also in wellbeing mode)."
      security [ { bearer: [] } ]
      consumes "multipart/form-data"
      produces "application/json"
      parameter name: :description, in: :formData, type: :string, required: false
      parameter name: :photo, in: :formData, type: :file, required: false

      response "200", "estimate" do
        schema type: :object, properties: {
          estimate: { type: :object, properties: {
            name: { type: :string }, meal_type: { type: :string, enum: MealLog::MEAL_TYPES }, calories: { type: :integer },
            confidence: { type: :string, enum: %w[low medium high] }, notes: { type: :string },
            items: { type: :array, items: { type: :object, properties: { name: { type: :string }, portion: { type: :string }, calories: { type: :integer } } } }
          } },
          photo_signed_id: { type: :string, nullable: true }
        }
        let(:description) { "oatmeal and a banana" }
        before do
          json = { is_food: true, name: "Oatmeal", meal_type: "breakfast", confidence: "high", notes: "", total_calories: 355,
                   items: [ { name: "Oatmeal", portion: "1 bowl", calories: 355 } ] }.to_json
          allow(Coach::LlmClient).to receive(:new).and_return(FakeLlm.new([ FakeLlm.text(json) ]))
        end
        run_test!
      end

      response "422", "no photo or description / not food / invalid photo" do
        schema ref(:error)
        let(:description) { "" }
        run_test!
      end
    end
  end

  path "/api/v1/meal_logs/{id}/photo" do
    parameter name: :id, in: :path, type: :string, format: :uuid

    get "The meal's photo (owner only, requires the bearer token)" do
      tags "Meals"
      security [ { bearer: [] } ]
      produces "image/png", "image/jpeg", "image/webp"
      response "404", "no photo" do
        let(:id) { create(:meal_log, user: user).id }
        run_test!
      end
    end
  end

  path "/api/v1/subscription" do
    get "Current plan (free or premium), its limits and today's usage" do
      tags "Subscription"
      description "Plans are changed only on the server (subscription webhook or `rake plan:set`), never through the API. " \
                  "When a limit is hit, 429 responses carry `details.upgrade: true` if upgrading would lift it."
      security [ { bearer: [] } ]
      produces "application/json"
      response "200", "ok" do
        schema type: :object, properties: {
          plan: { type: :string, enum: PlanLimits::PLANS }, premium: { type: :boolean },
          expires_at: { type: :string, format: "date-time", nullable: true },
          limits: { type: :object, properties: { coach_messages_per_day: { type: :integer }, estimates_per_day: { type: :integer } } },
          usage: { type: :object, properties: { coach_messages_today: { type: :integer }, estimates_today: { type: :integer } } },
          features: { type: :object, properties: { ai_checkins: { type: :boolean } } },
          upgrade_available: { type: :boolean },
          ads_enabled: { type: :boolean, description: "False for premium users and for anyone in wellbeing mode" },
          premium_limits: { type: :object, properties: { coach_messages_per_day: { type: :integer }, estimates_per_day: { type: :integer }, ai_checkins: { type: :boolean }, ads: { type: :boolean } } }
        }
        run_test!
      end
    end
  end

  path "/api/v1/challenges" do
    get "The running habit challenge, the ones that can be started and the badges won" do
      tags "Challenges"
      security [ { bearer: [] } ]
      produces "application/json"
      response "200", "ok" do
        schema type: :object, required: %w[available catalog completed], properties: {
          available: { type: :boolean, description: "False in wellbeing mode" },
          active: { type: :object, nullable: true, properties: {
            id: { type: :string }, key: { type: :string }, started_on: { type: :string, format: :date }, ends_on: { type: :string, format: :date },
            length: { type: :integer }, goal: { type: :integer }, threshold: { type: :integer, nullable: true }, done_days: { type: :integer },
            today_done: { type: :boolean }, days_left: { type: :integer }, reachable: { type: :boolean },
            days: { type: :array, items: { type: :object, properties: { date: { type: :string, format: :date }, done: { type: :boolean, nullable: true } } } } } },
          catalog: { type: :array, items: { type: :object, properties: { key: { type: :string }, length: { type: :integer }, goal: { type: :integer }, needs_health: { type: :boolean } } } },
          completed: { type: :array, items: { type: :object, properties: { key: { type: :string }, completed_on: { type: :string, format: :date } } } }
        }
        run_test!
      end
    end

    post "Start a challenge (one at a time)" do
      tags "Challenges"
      security [ { bearer: [] } ]
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, schema: { type: :object, required: %w[challenge], properties: { challenge: { type: :object, properties: { key: { type: :string, enum: Challenge::CATALOG.keys } } } } }
      response("201", "started") { let(:body) { { challenge: { key: "log_meals" } } }; run_test! }
    end
  end

  path "/api/v1/challenges/{id}" do
    parameter name: :id, in: :path, type: :string
    delete "Stop the running challenge" do
      tags "Challenges"
      security [ { bearer: [] } ]
      response("204", "stopped") { let(:id) { user.challenges.create!(key: "habit", started_on: user.today).id }; run_test! }
    end
  end

  path "/api/v1/steps" do
    get "The last 7 days of synced steps against the daily step goal" do
      tags "Health sync"
      security [ { bearer: [] } ]
      produces "application/json"
      response "200", "ok" do
        schema type: :object, required: %w[connected days], properties: {
          connected: { type: :boolean }, target: { type: :integer, nullable: true, description: "Null in wellbeing mode" },
          today: { type: :integer, nullable: true }, average: { type: :integer, nullable: true, description: "Over finished days with steps" },
          days_reached: { type: :integer, nullable: true },
          days: { type: :array, items: { type: :object, properties: { date: { type: :string, format: :date }, steps: { type: :integer, nullable: true } } } }
        }
        run_test!
      end
    end
  end

  path "/api/v1/health" do
    get "Health platform connection status" do
      tags "Health sync"
      description "Apple Health / Health Connect sync. The app reads the platform store on the device (after the user grants permission) " \
                  "and sends batches here; the server never contacts the platform. Disconnecting deletes everything synced."
      security [ { bearer: [] } ]
      produces "application/json"
      response "200", "ok" do
        schema type: :object, properties: {
          connected: { type: :boolean }, source: { type: :string, enum: User::HEALTH_SOURCES, nullable: true },
          connected_at: { type: :string, format: "date-time", nullable: true }, last_synced_at: { type: :string, format: "date-time", nullable: true },
          share_activity_with_coach: { type: :boolean }
        }
        run_test!
      end
    end

    patch "Opt in or out of sharing phone activity with the AI coach (off by default)" do
      tags "Health sync"
      security [ { bearer: [] } ]
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, schema: { type: :object, required: %w[share_activity_with_coach], properties: { share_activity_with_coach: { type: :boolean } } }
      response("200", "ok") { let(:body) { { share_activity_with_coach: true } }; run_test! }
    end
  end

  path "/api/v1/health/connect" do
    post "Mark a health platform as connected (call after the OS permission is granted)" do
      tags "Health sync"
      security [ { bearer: [] } ]
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, schema: { type: :object, required: %w[source], properties: { source: { type: :string, enum: User::HEALTH_SOURCES } } }
      response("201", "connected") { let(:body) { { source: "apple_health" } }; run_test! }
      response("422", "unknown source") { schema ref(:error); let(:body) { { source: "fitbit" } }; run_test! }
    end
  end

  path "/api/v1/health/connection" do
    delete "Disconnect and delete everything that was synced (manual entries are kept)" do
      tags "Health sync"
      security [ { bearer: [] } ]
      response("204", "no content") { run_test! }
    end
  end

  path "/api/v1/health/sync" do
    post "Send a batch of weights, workouts and daily activity read from the health platform" do
      tags "Health sync"
      description "Idempotent per `external_id` (and per date for activity). Manual entries are never overwritten; a manual workout of the same type " \
                  "on the same day prevents a duplicate. At most 500 items per list, dates within the last 400 days. Invalid items are reported in `errors`."
      security [ { bearer: [] } ]
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, schema: { type: :object, properties: {
        weights: { type: :array, items: { type: :object, properties: { external_id: { type: :string }, measured_at: { type: :string, format: "date-time" }, weight_kg: { type: :number } } } },
        workouts: { type: :array, items: { type: :object, properties: { external_id: { type: :string }, workout_type: { type: :string }, started_at: { type: :string, format: "date-time" }, duration_min: { type: :integer }, calories_burned: { type: :integer } } } },
        activity: { type: :array, items: { type: :object, properties: { date: { type: :string, format: :date }, steps: { type: :integer }, active_kcal: { type: :integer } } } }
      } }
      response "200", "applied" do
        let(:counts) { { type: :object, properties: { created: { type: :integer }, updated: { type: :integer }, skipped: { type: :integer }, invalid: { type: :integer } } } }
        schema type: :object, properties: { weights: { type: :object }, workouts: { type: :object }, activity: { type: :object }, errors: { type: :array, items: { type: :string } } }
        before { user.update!(health_source: "apple_health") }
        let(:body) { { weights: [ { external_id: "w1", measured_at: Time.current.iso8601, weight_kg: 82.4 } ], activity: [ { date: Date.current.iso8601, steps: 5000 } ] } }
        run_test!
      end
      response "409", "not connected" do
        schema ref(:error)
        let(:body) { { weights: [] } }
        run_test!
      end
    end
  end

  path "/api/v1/health/pending_exports" do
    get "Manual weigh-ins not yet written to the health platform" do
      tags "Health sync"
      security [ { bearer: [] } ]
      produces "application/json"
      response "200", "ok" do
        before { user.update!(health_source: "health_connect") }
        schema type: :object, properties: { data: { type: :array, items: { type: :object, properties: { id: { type: :string }, measured_on: { type: :string, format: :date }, weight_kg: { type: :number } } } } }
        run_test!
      end
    end
  end

  path "/api/v1/health/exported" do
    post "Mark weigh-ins as written to the health platform" do
      tags "Health sync"
      security [ { bearer: [] } ]
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, schema: { type: :object, required: %w[ids], properties: { ids: { type: :array, items: { type: :string } } } }
      response "200", "ok" do
        before { user.update!(health_source: "health_connect") }
        let(:body) { { ids: [] } }
        run_test!
      end
    end
  end

  path "/api/v1/health/activity_suggestion" do
    get "A confirmable suggestion to change the activity level (and calorie target) based on a month of steps, or null" do
      tags "Health sync"
      description "One level at a time, needs 14+ days of data, keeps your deficit or surplus, never below the calorie floor, never in wellbeing mode, " \
                  "and at most once a month. The app applies it with PATCH /profile after the user confirms."
      security [ { bearer: [] } ]
      produces "application/json"
      response "200", "ok" do
        schema type: :object, properties: { suggestion: { type: :object, nullable: true, properties: {
          current_level: { type: :string }, suggested_level: { type: :string }, avg_steps: { type: :integer }, days_with_data: { type: :integer },
          current_calorie_target: { type: :integer }, suggested_calorie_target: { type: :integer } } } }
        run_test!
      end
    end
  end

  path "/api/v1/health/activity_suggestion/dismiss" do
    post "Dismiss the suggestion for 30 days" do
      tags "Health sync"
      security [ { bearer: [] } ]
      response("204", "no content") { run_test! }
    end
  end

  path "/api/v1/dashboard" do
    get "Today (or another day): calories vs target, workouts, streak, weight progress" do
      tags "Dashboard"
      security [ { bearer: [] } ]
      produces "application/json"
      parameter name: :date, in: :query, type: :string, format: :date, required: false, description: "Defaults to the user's today"
      response "200", "ok" do
        schema type: :object, properties: {
          date: { type: :string, format: :date },
          calories: { type: :object, properties: { consumed: { type: :integer }, target: { type: :integer, nullable: true }, remaining: { type: :integer, nullable: true },
                                                   burned: { type: :integer, nullable: true, description: "Estimated resting energy plus exercise; null without height, age and sex" } } },
          workouts_done: { type: :integer }, streak_days: { type: :integer, description: "Consecutive days with a meal logged" },
          best_streak_days: { type: :integer, description: "Longest run of logged days so far" },
          wellbeing_mode: { type: :boolean, description: "True while the user is in wellbeing mode (no targets, no upsells)" },
          streak_milestone: { type: :integer, nullable: true, description: "Highest streak badge reached (7, 14, 30, 60, 100, 200, 365), or null" },
          weekly_budget: { type: :object, nullable: true, description: "Today only: the week as 7 x the daily target, with a temporary gentle recovery plan when over. Null for other days, gain goals, wellbeing mode, no target or an empty week",
                           properties: {
                             status: { type: :string, enum: %w[on_track week_over today_over] }, from: { type: :string, format: :date }, to: { type: :string, format: :date },
                             daily_target: { type: :integer }, weekly_budget: { type: :integer }, eaten_kcal: { type: :integer }, remaining_kcal: { type: :integer },
                             today_over_kcal: { type: :integer }, week_over_kcal: { type: :integer }, adjusted_target: { type: :integer, nullable: true },
                             daily_cut: { type: :integer }, plan_days: { type: :integer }, recovered_kcal: { type: :integer },
                             leftover_kcal: { type: :integer, description: "Does not fit in a gentle plan and is let go" },
                             days: { type: :array, items: { type: :object, properties: { date: { type: :string, format: :date }, target: { type: :integer }, eaten: { type: :integer, nullable: true } } } },
                             balance_kcal: { type: :integer, nullable: true, description: "Estimated week burn minus planned intake; positive is still a loss week" },
                             light_snacks: { type: :array, items: { type: :object, properties: { key: { type: :string }, kcal: { type: :integer } } } }
                           } },
          weight: { type: :object, properties: { latest_kg: { type: :number, nullable: true }, start_kg: { type: :number, nullable: true },
                                                 target_kg: { type: :number, nullable: true }, progress_pct: { type: :number, nullable: true } } }
        }
        run_test!
      end
    end
  end

  path "/api/v1/summaries/days" do
    get "Calories eaten per day, to colour a week strip or month calendar" do
      tags "Dashboard"
      security [ { bearer: [] } ]
      produces "application/json"
      parameter name: :from, in: :query, type: :string, format: :date, required: false, description: "Defaults to 6 days before `to`"
      parameter name: :to, in: :query, type: :string, format: :date, required: false, description: "Defaults to the user's today; at most 62 days after `from`"
      response "200", "ok" do
        schema type: :object, required: %w[days], properties: {
          target: { type: :integer, nullable: true }, goal_type: { type: :string, nullable: true }, wellbeing_mode: { type: :boolean },
          low_intake_kcal: { type: :integer },
          days: { type: :array, items: { type: :object, properties: { date: { type: :string, format: :date }, calories: { type: :integer } } } }
        }
        run_test!
      end
    end
  end

  path "/api/v1/summaries/weekly" do
    get "Monday-Sunday summary" do
      tags "Dashboard"
      security [ { bearer: [] } ]
      produces "application/json"
      parameter name: :week_of, in: :query, type: :string, format: :date, required: false, description: "Any date inside the week"
      response "200", "ok" do
        schema type: :object, properties: {
          from: { type: :string, format: :date }, to: { type: :string, format: :date }, target: { type: :integer, nullable: true },
          days: { type: :array, items: { type: :object, properties: { date: { type: :string, format: :date }, calories: { type: :integer } } } },
          avg_calories: { type: :integer, nullable: true }, days_logged: { type: :integer }, workouts_done: { type: :integer },
          workouts_skipped: { type: :integer }, weight_change_kg: { type: :number, nullable: true }
        }
        run_test!
      end
    end
  end

  path "/api/v1/reminders" do
    get "List reminders (push notifications sent by the server at local_time)" do
      tags "Reminders"
      security [ { bearer: [] } ]
      produces "application/json"
      response("200", "ok") { schema collection(:reminder); run_test! }
    end

    post "Create a reminder" do
      tags "Reminders"
      security [ { bearer: [] } ]
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, schema: { type: :object, required: %w[reminder], properties: { reminder: ref(:reminder) } }
      response "201", "created" do
        schema ref(:reminder)
        let(:body) { { reminder: { kind: "meal", local_time: "12:30" } } }
        run_test!
      end
      response "422", "validation failed" do
        schema ref(:error)
        let(:body) { { reminder: { kind: "nap", local_time: "12:30" } } }
        run_test!
      end
    end
  end

  path "/api/v1/reminders/{id}" do
    parameter name: :id, in: :path, type: :string, format: :uuid
    let(:id) { create(:reminder, user: user).id }

    patch "Update a reminder" do
      tags "Reminders"
      security [ { bearer: [] } ]
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, schema: { type: :object, properties: { reminder: ref(:reminder) } }
      response "200", "ok" do
        schema ref(:reminder)
        let(:body) { { reminder: { enabled: false } } }
        run_test!
      end
    end

    delete "Delete a reminder" do
      tags "Reminders"
      security [ { bearer: [] } ]
      response("204", "no content") { run_test! }
    end
  end

  path "/api/v1/recipes" do
    get "Recipes the coach wrote in the chat, newest first (kept after the chat is cleared)" do
      tags "Recipes"
      security [ { bearer: [] } ]
      produces "application/json"
      response("200", "ok") { schema collection(:recipe); run_test! }
    end
  end

  path "/api/v1/recipes/{id}" do
    parameter name: :id, in: :path, type: :string, format: :uuid
    let(:id) { user.recipes.create!(title: "Wraps", ingredients: [ "2 eggs" ], steps: [ "Mix" ]).id }

    get "One recipe" do
      tags "Recipes"
      security [ { bearer: [] } ]
      produces "application/json"
      response("200", "ok") { schema ref(:recipe); run_test! }
    end

    delete "Delete a recipe" do
      tags "Recipes"
      security [ { bearer: [] } ]
      response("204", "no content") { run_test! }
    end
  end

  path "/api/v1/coach/conversation" do
    get "The user's coach chat (oldest first within a page of 50)" do
      tags "Coach"
      security [ { bearer: [] } ]
      produces "application/json"
      parameter name: :before, in: :query, type: :string, format: "date-time", required: false, description: "Load messages older than this timestamp"
      response "200", "ok" do
        schema type: :object, properties: {
          id: { type: :string, format: :uuid }, safety_mode: { type: :boolean, description: "True while wellbeing mode is on (no numbers/targets/plans)" },
          has_more: { type: :boolean },
          data: { type: :array, items: { type: :object, properties: {
            id: { type: :string }, role: { type: :string, enum: Message::ROLES }, kind: { type: :string, enum: Message::KINDS }, content: { type: :string },
            tool_events: { type: :array, items: { type: :object } }, created_at: { type: :string, format: "date-time" },
            proposals: { type: :array, items: ref(:proposal) }
          } } }
        }
        run_test!
      end
    end

    delete "Permanently delete the chat history" do
      tags "Coach"
      security [ { bearer: [] } ]
      response("204", "no content") { run_test! }
    end
  end

  path "/api/v1/coach/conversation/messages" do
    post "Send a message; the coach's reply is written in the background (poll GET /coach/messages/{id})" do
      tags "Coach"
      description "Returns 202 at once with the saved user message and a `reply` placeholder (status `streaming`, empty content). A background job " \
                  "fills the reply in while the model works; poll `GET /coach/messages/{id}` until `status` is `complete` or `failed`. " \
                  "409 `reply_in_progress` while the previous reply is still being written. 429 (JSON) when a per-user limit is hit; " \
                  "includes `Retry-After` and `details.upgrade`."
      security [ { bearer: [] } ]
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, schema: { type: :object, required: %w[message], properties: { message: { type: :string, maxLength: 2000 } } }

      response "202", "accepted" do
        schema type: :object, properties: { message: ref(:coach_message), reply: ref(:coach_message) }
        let(:body) { { message: "hi" } }
        run_test!
      end

      response "422", "blank or too long" do
        schema ref(:error)
        let(:body) { { message: "" } }
        run_test!
      end

      response "429", "rate limited" do
        schema ref(:error)
        let(:body) { { message: "hi" } }
        before { Coach::RateLimiter::BURST.times { Conversation.current_for(user).messages.create!(role: "user", content: "x") } }
        run_test!
      end
    end
  end

  path "/api/v1/coach/messages/{id}" do
    parameter name: :id, in: :path, type: :string, format: :uuid
    let(:id) { Conversation.current_for(user).messages.create!(role: "assistant", content: "Hello!").id }

    get "A coach message: poll it while its status is `streaming`" do
      tags "Coach"
      security [ { bearer: [] } ]
      produces "application/json"
      response("200", "ok") { schema ref(:coach_message); run_test! }
      response("404", "not found") { schema ref(:error); let(:id) { SecureRandom.uuid }; run_test! }
    end
  end

  path "/api/v1/coach/proposals/{id}/accept" do
    parameter name: :id, in: :path, type: :string, format: :uuid
    let(:id) { user.plan_change_proposals.create!(summary: "Add a snack", payload: [ { "action" => "add", "fields" => { "kind" => "meal", "title" => "Snack" } } ]).id }

    post "Accept a coach suggestion (applies the plan change)" do
      tags "Coach"
      security [ { bearer: [] } ]
      produces "application/json"
      response("200", "accepted") { schema ref(:proposal); run_test! }
    end
  end

  path "/api/v1/coach/proposals/{id}/reject" do
    parameter name: :id, in: :path, type: :string, format: :uuid
    let(:id) { user.plan_change_proposals.create!(summary: "Add a snack", payload: [ { "action" => "add", "fields" => { "kind" => "meal", "title" => "Snack" } } ]).id }

    post "Reject a coach suggestion" do
      tags "Coach"
      security [ { bearer: [] } ]
      produces "application/json"
      response("200", "rejected") { schema ref(:proposal); run_test! }
    end
  end

  path "/api/v1/coach/usage" do
    get "Today's coach usage vs limits" do
      tags "Coach"
      security [ { bearer: [] } ]
      produces "application/json"
      response "200", "ok" do
        schema type: :object, properties: { messages_today: { type: :integer }, messages_limit: { type: :integer }, tokens_today: { type: :integer },
                                            cost_usd_today: { type: :number }, cost_usd_limit: { type: :number } }
        run_test!
      end
    end
  end

  path "/api/v1/water_logs" do
    get "List water logs" do
      tags "Water"
      security [ { bearer: [] } ]
      produces "application/json"
      range_params
      response("200", "ok") { schema collection(:water_log); run_test! }
    end

    post "Log water (ml)" do
      tags "Water"
      security [ { bearer: [] } ]
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, schema: { type: :object, required: %w[water_log], properties: { water_log: ref(:water_log) } }
      response "201", "created" do
        schema ref(:water_log)
        let(:body) { { water_log: { amount_ml: 250 } } }
        run_test!
      end
      response "422", "validation failed" do
        schema ref(:error)
        let(:body) { { water_log: { amount_ml: 0 } } }
        run_test!
      end
    end
  end

  path "/api/v1/water_logs/{id}" do
    parameter name: :id, in: :path, type: :string, format: :uuid
    let(:id) { create(:water_log, user: user).id }

    delete "Delete a water log" do
      tags "Water"
      security [ { bearer: [] } ]
      response("204", "no content") { run_test! }
    end
  end

  path "/api/v1/devices" do
    post "Register an Expo push token (idempotent)" do
      tags "Devices"
      security [ { bearer: [] } ]
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, schema: { type: :object, required: %w[device], properties: { device: ref(:device) } }
      response "201", "created" do
        schema ref(:device)
        let(:body) { { device: { expo_push_token: "ExponentPushToken[abc]", platform: "ios" } } }
        run_test!
      end
    end
  end

  path "/api/v1/devices/{token}" do
    delete "Unregister a push token (URL-encode it)" do
      tags "Devices"
      security [ { bearer: [] } ]
      parameter name: :token, in: :path, type: :string
      let(:token) { CGI.escape(user.devices.create!(expo_push_token: "ExponentPushToken[x]").expo_push_token) }
      response("204", "no content") { run_test! }
    end
  end
end
