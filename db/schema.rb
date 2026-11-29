# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_11_29_100001) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "citext"
  enable_extension "pg_catalog.plpgsql"

  create_table "active_storage_attachments", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.string "name", null: false
    t.string "record_type", null: false
    t.uuid "record_id", null: false
    t.uuid "blob_id", null: false
    t.datetime "created_at", null: false
    t.index ["blob_id"], name: "index_active_storage_attachments_on_blob_id"
    t.index ["record_type", "record_id", "name", "blob_id"], name: "index_active_storage_attachments_uniqueness", unique: true
  end

  create_table "active_storage_blobs", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.string "key", null: false
    t.string "filename", null: false
    t.string "content_type"
    t.text "metadata"
    t.string "service_name", null: false
    t.bigint "byte_size", null: false
    t.string "checksum"
    t.datetime "created_at", null: false
    t.index ["key"], name: "index_active_storage_blobs_on_key", unique: true
  end

  create_table "active_storage_variant_records", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "blob_id", null: false
    t.string "variation_digest", null: false
    t.index ["blob_id", "variation_digest"], name: "index_active_storage_variant_records_uniqueness", unique: true
  end

  create_table "ai_requests", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.string "kind", null: false
    t.string "status", default: "pending", null: false
    t.jsonb "input", default: {}, null: false
    t.jsonb "result"
    t.jsonb "error"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["created_at"], name: "index_ai_requests_on_created_at"
    t.index ["user_id", "kind", "status"], name: "index_ai_requests_on_user_id_and_kind_and_status"
  end

  create_table "challenges", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.string "key", null: false
    t.date "started_on", null: false
    t.integer "threshold"
    t.date "completed_on"
    t.datetime "closed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id"], name: "index_challenges_on_user_id"
    t.index ["user_id"], name: "index_challenges_one_active_per_user", unique: true, where: "(closed_at IS NULL)"
  end

  create_table "coach_checkins", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.uuid "message_id"
    t.string "kind", null: false
    t.date "local_date", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["message_id"], name: "index_coach_checkins_on_message_id"
    t.index ["user_id", "kind", "local_date"], name: "index_coach_checkins_on_user_id_and_kind_and_local_date", unique: true
    t.index ["user_id"], name: "index_coach_checkins_on_user_id"
  end

  create_table "coach_engagements", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "nutritionist_id", null: false
    t.uuid "user_id"
    t.string "user_email", null: false
    t.string "user_name"
    t.datetime "started_at", null: false
    t.datetime "ended_at"
    t.string "ended_by"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["nutritionist_id", "started_at"], name: "index_coach_engagements_on_nutritionist_id_and_started_at"
    t.index ["nutritionist_id"], name: "index_coach_engagements_on_nutritionist_id"
    t.index ["user_id"], name: "index_coach_engagements_on_user_id"
  end

  create_table "coach_invites", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "nutritionist_id", null: false
    t.string "token", null: false
    t.string "label"
    t.datetime "expires_at", null: false
    t.datetime "redeemed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["nutritionist_id"], name: "index_coach_invites_on_nutritionist_id"
    t.index ["token"], name: "index_coach_invites_on_token", unique: true
  end

  create_table "coach_links", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "nutritionist_id", null: false
    t.uuid "user_id", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.datetime "expires_at"
    t.index ["nutritionist_id"], name: "index_coach_links_on_nutritionist_id"
    t.index ["user_id"], name: "index_coach_links_on_user_id", unique: true
  end

  create_table "coach_usages", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.uuid "conversation_id"
    t.string "purpose", null: false
    t.string "model", null: false
    t.integer "input_tokens", default: 0, null: false
    t.integer "output_tokens", default: 0, null: false
    t.integer "cache_read_tokens", default: 0, null: false
    t.integer "cache_creation_tokens", default: 0, null: false
    t.bigint "cost_micros", default: 0, null: false
    t.datetime "created_at", null: false
    t.string "plan"
    t.index ["conversation_id"], name: "index_coach_usages_on_conversation_id"
    t.index ["plan", "created_at"], name: "index_coach_usages_on_plan_and_created_at"
    t.index ["user_id", "created_at"], name: "index_coach_usages_on_user_id_and_created_at"
    t.index ["user_id"], name: "index_coach_usages_on_user_id"
  end

  create_table "conversations", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.string "title"
    t.text "summary"
    t.datetime "summarized_through_at"
    t.datetime "last_message_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id"], name: "index_conversations_on_user_id"
  end

  create_table "daily_activities", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.date "date", null: false
    t.integer "steps", default: 0, null: false
    t.integer "active_kcal"
    t.string "source", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id", "date"], name: "index_daily_activities_on_user_id_and_date", unique: true
    t.index ["user_id"], name: "index_daily_activities_on_user_id"
  end

  create_table "devices", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.string "expo_push_token", null: false
    t.string "platform"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["expo_push_token"], name: "index_devices_on_expo_push_token", unique: true
    t.index ["user_id"], name: "index_devices_on_user_id"
  end

  create_table "fasts", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.string "protocol", null: false
    t.integer "target_hours", null: false
    t.datetime "started_at", null: false
    t.datetime "ended_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id", "started_at"], name: "index_fasts_on_user_id_and_started_at"
    t.index ["user_id"], name: "index_fasts_on_user_id"
    t.index ["user_id"], name: "index_fasts_one_active_per_user", unique: true, where: "(ended_at IS NULL)"
  end

  create_table "meal_logs", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.uuid "plan_item_id"
    t.date "eaten_on", null: false
    t.string "meal_type", null: false
    t.string "name", null: false
    t.integer "calories", null: false
    t.decimal "protein_g", precision: 6, scale: 1
    t.decimal "carbs_g", precision: 6, scale: 1
    t.decimal "fat_g", precision: 6, scale: 1
    t.datetime "logged_at", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "calorie_source", default: "manual", null: false
    t.jsonb "estimate_details", default: {}, null: false
    t.uuid "saved_food_id"
    t.decimal "portions", precision: 5, scale: 2
    t.index ["plan_item_id"], name: "index_meal_logs_on_plan_item_id"
    t.index ["saved_food_id"], name: "index_meal_logs_on_saved_food_id"
    t.index ["user_id", "eaten_on"], name: "index_meal_logs_on_user_id_and_eaten_on"
    t.index ["user_id"], name: "index_meal_logs_on_user_id"
  end

  create_table "messages", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "conversation_id", null: false
    t.string "role", null: false
    t.string "kind", default: "chat", null: false
    t.text "content", null: false
    t.jsonb "tool_events", default: [], null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "status", default: "complete", null: false
    t.string "error_code"
    t.index ["conversation_id", "created_at"], name: "index_messages_on_conversation_id_and_created_at"
    t.index ["conversation_id", "status"], name: "index_messages_on_conversation_id_and_status"
    t.index ["conversation_id"], name: "index_messages_on_conversation_id"
  end

  create_table "nutritionists", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.citext "email", null: false
    t.string "password_digest", null: false
    t.string "name", null: false
    t.string "plan", default: "starter", null: false
    t.datetime "plan_expires_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "client_fee_cents", default: 0, null: false
    t.index ["email"], name: "index_nutritionists_on_email", unique: true
  end

  create_table "plan_change_proposals", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.uuid "message_id"
    t.string "summary", null: false
    t.jsonb "payload", default: [], null: false
    t.string "status", default: "pending", null: false
    t.datetime "decided_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["message_id"], name: "index_plan_change_proposals_on_message_id"
    t.index ["user_id"], name: "index_plan_change_proposals_on_user_id"
  end

  create_table "plan_items", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.string "kind", null: false
    t.string "title", null: false
    t.string "category"
    t.time "time_of_day"
    t.integer "days_of_week", default: [0, 1, 2, 3, 4, 5, 6], null: false, array: true
    t.integer "target_calories"
    t.integer "target_duration_min"
    t.boolean "active", default: true, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id", "active"], name: "index_plan_items_on_user_id_and_active"
    t.index ["user_id"], name: "index_plan_items_on_user_id"
  end

  create_table "profiles", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.date "birth_date"
    t.string "sex"
    t.decimal "height_cm", precision: 5, scale: 1
    t.string "activity_level"
    t.decimal "start_weight_kg", precision: 5, scale: 1
    t.decimal "target_weight_kg", precision: 5, scale: 1
    t.date "target_date"
    t.integer "daily_calorie_target"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "daily_water_target_ml"
    t.string "goal_type", default: "lose", null: false
    t.jsonb "recipe_preferences", default: {}, null: false
    t.integer "daily_step_target"
    t.index ["user_id"], name: "index_profiles_on_user_id", unique: true
  end

  create_table "progress_photos", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.date "taken_on", null: false
    t.string "note"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id", "taken_on"], name: "index_progress_photos_on_user_id_and_taken_on"
    t.index ["user_id"], name: "index_progress_photos_on_user_id"
  end

  create_table "promos", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.string "name", null: false
    t.string "title", null: false
    t.text "body"
    t.string "badge"
    t.string "cta_label"
    t.string "cta_url"
    t.datetime "starts_at", null: false
    t.datetime "ends_at", null: false
    t.boolean "enabled", default: true, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "image_url"
    t.string "plan_label"
    t.string "price_label"
    t.string "old_price_label"
    t.index ["enabled", "starts_at", "ends_at"], name: "index_promos_on_enabled_and_starts_at_and_ends_at"
  end

  create_table "recipes", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.uuid "message_id"
    t.string "title", null: false
    t.integer "servings", default: 1, null: false
    t.integer "calories_per_serving"
    t.integer "protein_g_per_serving"
    t.jsonb "ingredients", default: [], null: false
    t.jsonb "steps", default: [], null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "emoji"
    t.string "source", default: "coach", null: false
    t.integer "minutes"
    t.string "meal_type"
    t.index ["message_id"], name: "index_recipes_on_message_id"
    t.index ["user_id", "created_at"], name: "index_recipes_on_user_id_and_created_at"
    t.index ["user_id", "source", "created_at"], name: "index_recipes_on_user_id_and_source_and_created_at"
    t.index ["user_id"], name: "index_recipes_on_user_id"
  end

  create_table "reminders", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.string "kind", null: false
    t.string "title"
    t.time "local_time", null: false
    t.integer "days_of_week", default: [0, 1, 2, 3, 4, 5, 6], null: false, array: true
    t.boolean "enabled", default: true, null: false
    t.date "last_sent_on"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "meal_type"
    t.index ["enabled", "local_time"], name: "index_reminders_on_enabled_and_local_time"
    t.index ["user_id"], name: "index_reminders_on_user_id"
  end

  create_table "saved_foods", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.string "name", null: false
    t.string "serving"
    t.integer "calories", null: false
    t.decimal "protein_g", precision: 6, scale: 1
    t.decimal "carbs_g", precision: 6, scale: 1
    t.decimal "fat_g", precision: 6, scale: 1
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.decimal "portions_total", precision: 7, scale: 2
    t.date "expires_on"
    t.index ["user_id", "name"], name: "index_saved_foods_on_user_id_and_name"
    t.index ["user_id"], name: "index_saved_foods_on_user_id"
  end

  create_table "sessions", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.string "token_digest", null: false
    t.string "device_name"
    t.string "ip_address"
    t.datetime "last_used_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["token_digest"], name: "index_sessions_on_token_digest", unique: true
    t.index ["user_id"], name: "index_sessions_on_user_id"
  end

  create_table "trial_claims", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.string "device_digest", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["device_digest"], name: "index_trial_claims_on_device_digest", unique: true
  end

  create_table "users", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.citext "email", null: false
    t.string "password_digest", null: false
    t.string "name"
    t.string "time_zone", default: "UTC", null: false
    t.string "unit_system", default: "metric", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.boolean "coach_checkins_enabled", default: true, null: false
    t.datetime "coach_safety_until"
    t.datetime "email_confirmed_at"
    t.string "plan", default: "free", null: false
    t.datetime "plan_expires_at"
    t.string "health_source"
    t.datetime "health_connected_at"
    t.datetime "health_last_synced_at"
    t.boolean "share_activity_with_coach", default: false, null: false
    t.datetime "health_nudge_dismissed_at"
    t.datetime "plan_event_at"
    t.string "locale", default: "en", null: false
    t.boolean "admin", default: false, null: false
    t.datetime "trial_ends_at"
    t.datetime "trial_ending_notified_at"
    t.datetime "trial_converted_at"
    t.string "google_sub"
    t.index ["email"], name: "index_users_on_email", unique: true
    t.index ["google_sub"], name: "index_users_on_google_sub", unique: true
  end

  create_table "waist_measurements", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.date "measured_on", null: false
    t.decimal "waist_cm", precision: 4, scale: 1, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id", "measured_on"], name: "index_waist_measurements_on_user_id_and_measured_on", unique: true
    t.index ["user_id"], name: "index_waist_measurements_on_user_id"
  end

  create_table "water_logs", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.date "logged_on", null: false
    t.integer "amount_ml", null: false
    t.datetime "logged_at", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id", "logged_on"], name: "index_water_logs_on_user_id_and_logged_on"
    t.index ["user_id"], name: "index_water_logs_on_user_id"
  end

  create_table "weigh_ins", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.date "measured_on", null: false
    t.decimal "weight_kg", precision: 5, scale: 1, null: false
    t.text "note"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "source", default: "manual", null: false
    t.string "external_id"
    t.datetime "measured_at"
    t.datetime "exported_at"
    t.index ["user_id", "measured_on"], name: "index_weigh_ins_on_user_id_and_measured_on", unique: true
    t.index ["user_id", "source", "external_id"], name: "index_weigh_ins_on_source_external_id", unique: true, where: "(external_id IS NOT NULL)"
    t.index ["user_id"], name: "index_weigh_ins_on_user_id"
  end

  create_table "workout_logs", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.uuid "plan_item_id"
    t.date "performed_on", null: false
    t.string "workout_type", null: false
    t.integer "duration_min"
    t.string "status", default: "done", null: false
    t.integer "calories_burned"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "source", default: "manual", null: false
    t.string "external_id"
    t.datetime "started_at"
    t.index ["plan_item_id"], name: "index_workout_logs_on_plan_item_id"
    t.index ["user_id", "performed_on"], name: "index_workout_logs_on_user_id_and_performed_on"
    t.index ["user_id", "source", "external_id"], name: "index_workout_logs_on_source_external_id", unique: true, where: "(external_id IS NOT NULL)"
    t.index ["user_id"], name: "index_workout_logs_on_user_id"
  end

  add_foreign_key "active_storage_attachments", "active_storage_blobs", column: "blob_id"
  add_foreign_key "active_storage_variant_records", "active_storage_blobs", column: "blob_id"
  add_foreign_key "ai_requests", "users", on_delete: :cascade
  add_foreign_key "challenges", "users", on_delete: :cascade
  add_foreign_key "coach_checkins", "messages", on_delete: :nullify
  add_foreign_key "coach_checkins", "users"
  add_foreign_key "coach_engagements", "nutritionists"
  add_foreign_key "coach_engagements", "users", on_delete: :nullify
  add_foreign_key "coach_invites", "nutritionists"
  add_foreign_key "coach_links", "nutritionists"
  add_foreign_key "coach_links", "users"
  add_foreign_key "coach_usages", "conversations", on_delete: :nullify
  add_foreign_key "coach_usages", "users"
  add_foreign_key "conversations", "users"
  add_foreign_key "daily_activities", "users"
  add_foreign_key "devices", "users"
  add_foreign_key "fasts", "users"
  add_foreign_key "meal_logs", "plan_items", on_delete: :nullify
  add_foreign_key "meal_logs", "saved_foods", on_delete: :nullify
  add_foreign_key "meal_logs", "users"
  add_foreign_key "messages", "conversations"
  add_foreign_key "plan_change_proposals", "messages", on_delete: :nullify
  add_foreign_key "plan_change_proposals", "users"
  add_foreign_key "plan_items", "users"
  add_foreign_key "profiles", "users"
  add_foreign_key "progress_photos", "users"
  add_foreign_key "recipes", "messages", on_delete: :nullify
  add_foreign_key "recipes", "users"
  add_foreign_key "reminders", "users"
  add_foreign_key "saved_foods", "users"
  add_foreign_key "sessions", "users"
  add_foreign_key "waist_measurements", "users"
  add_foreign_key "water_logs", "users"
  add_foreign_key "weigh_ins", "users"
  add_foreign_key "workout_logs", "plan_items", on_delete: :nullify
  add_foreign_key "workout_logs", "users"
end
