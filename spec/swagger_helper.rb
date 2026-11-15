require "rails_helper"

RSpec.configure do |config|
  config.openapi_root = Rails.root.join("swagger").to_s

  config.openapi_specs = {
    "v1/swagger.yaml" => {
      openapi: "3.0.1",
      info: { title: "AskMyDiet API", version: "v1",
              description: "Diet & fitness tracking API. Auth: `Authorization: Bearer <token>` from `POST /auth/google`. " \
                           "Errors always look like `{ error: { code, message, details } }`." },
      servers: [ { url: "http://localhost:3000", description: "Local" } ],
      components: {
        securitySchemes: { bearer: { type: :http, scheme: :bearer } },
        schemas: {
          error: {
            type: :object, required: %w[error],
            properties: { error: { type: :object, required: %w[code message],
                                   properties: { code: { type: :string }, message: { type: :string }, details: { type: :object, nullable: true } } } }
          },
          user: { type: :object, properties: { id: { type: :string, format: :uuid }, email: { type: :string }, name: { type: :string, nullable: true },
                                               time_zone: { type: :string }, unit_system: { type: :string, enum: %w[metric imperial] }, locale: { type: :string, enum: User::LOCALES, description: "Language for coach messages and notifications (device language at signup)" }, coach_checkins_enabled: { type: :boolean }, email_confirmed: { type: :boolean }, plan: { type: :string, enum: PlanLimits::PLANS } } },
          auth_response: { type: :object, required: %w[user token], properties: { user: { "$ref" => "#/components/schemas/user" }, token: { type: :string } } },
          profile: { type: :object, properties: {
            goal_type: { type: :string, enum: Profile::GOAL_TYPES },
            birth_date: { type: :string, format: :date, nullable: true }, sex: { type: :string, enum: Profile::SEXES, nullable: true },
            height_cm: { type: :number, nullable: true }, activity_level: { type: :string, enum: Profile::ACTIVITY_LEVELS, nullable: true },
            start_weight_kg: { type: :number, nullable: true }, target_weight_kg: { type: :number, nullable: true },
            target_date: { type: :string, format: :date, nullable: true }, daily_calorie_target: { type: :integer, nullable: true }
          } },
          plan_item: { type: :object, properties: {
            id: { type: :string, format: :uuid }, kind: { type: :string, enum: PlanItem::KINDS }, title: { type: :string }, category: { type: :string, nullable: true },
            time_of_day: { type: :string, example: "12:30", nullable: true }, days_of_week: { type: :array, items: { type: :integer }, description: "0 = Sunday .. 6 = Saturday" },
            target_calories: { type: :integer, nullable: true }, target_duration_min: { type: :integer, nullable: true }, active: { type: :boolean }
          } },
          meal_log: { type: :object, properties: {
            id: { type: :string, format: :uuid }, plan_item_id: { type: :string, nullable: true }, eaten_on: { type: :string, format: :date },
            meal_type: { type: :string, enum: MealLog::MEAL_TYPES }, name: { type: :string }, calories: { type: :integer },
            protein_g: { type: :number, nullable: true }, carbs_g: { type: :number, nullable: true }, fat_g: { type: :number, nullable: true },
            calorie_source: { type: :string, enum: MealLog::CALORIE_SOURCES }, estimate_details: { type: :object },
            has_photo: { type: :boolean }, photo_path: { type: :string, nullable: true, description: "Authenticated GET returns the image" },
            logged_at: { type: :string, format: "date-time" }
          } },
          workout_log: { type: :object, properties: {
            id: { type: :string, format: :uuid }, plan_item_id: { type: :string, nullable: true }, performed_on: { type: :string, format: :date },
            workout_type: { type: :string }, duration_min: { type: :integer, nullable: true }, status: { type: :string, enum: WorkoutLog::STATUSES },
            calories_burned: { type: :integer, nullable: true }
          } },
          weigh_in: { type: :object, properties: {
            id: { type: :string, format: :uuid }, measured_on: { type: :string, format: :date }, weight_kg: { type: :number }, note: { type: :string, nullable: true }
          } },
          reminder: { type: :object, properties: {
            id: { type: :string, format: :uuid }, kind: { type: :string, enum: Reminder::KINDS }, title: { type: :string, nullable: true },
            local_time: { type: :string, example: "12:30" }, days_of_week: { type: :array, items: { type: :integer } }, enabled: { type: :boolean }
          } },
          water_log: { type: :object, properties: { id: { type: :string, format: :uuid }, logged_on: { type: :string, format: :date }, amount_ml: { type: :integer, maximum: 2000 }, logged_at: { type: :string, format: "date-time" } } },
          coach_message: { type: :object, properties: {
            id: { type: :string }, role: { type: :string, enum: Message::ROLES }, kind: { type: :string, enum: Message::KINDS }, content: { type: :string },
            status: { type: :string, enum: Message::STATUSES, description: "streaming while the reply is being written; a long-silent one is reported as failed" },
            error_code: { type: :string, nullable: true }, tool_events: { type: :array, items: { type: :object } },
            created_at: { type: :string, format: "date-time" }, proposals: { type: :array, items: { type: :object } },
            recipes: { type: :array, items: { "$ref" => "#/components/schemas/recipe" } }
          } },
          recipe: { type: :object, properties: {
            id: { type: :string, format: :uuid }, title: { type: :string }, emoji: { type: :string, nullable: true }, servings: { type: :integer },
            calories_per_serving: { type: :integer, nullable: true }, protein_g_per_serving: { type: :integer, nullable: true },
            ingredients: { type: :array, items: { type: :string } }, steps: { type: :array, items: { type: :string } },
            created_at: { type: :string, format: "date-time" }
          } },
          proposal: { type: :object, properties: {
            id: { type: :string, format: :uuid }, summary: { type: :string }, status: { type: :string, enum: PlanChangeProposal::STATUSES },
            changes: { type: :array, items: { type: :object, description: "action: add | update | remove | set_calorie_target" } }
          } },
          device: { type: :object, properties: { id: { type: :string, format: :uuid }, expo_push_token: { type: :string }, platform: { type: :string, nullable: true } } }
        }
      }
    }
  }

  config.openapi_format = :yaml
end
