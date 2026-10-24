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

ActiveRecord::Schema[8.1].define(version: 2026_10_24_210001) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "citext"
  enable_extension "pg_catalog.plpgsql"

  create_table "devices", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.string "expo_push_token", null: false
    t.string "platform"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["expo_push_token"], name: "index_devices_on_expo_push_token", unique: true
    t.index ["user_id"], name: "index_devices_on_user_id"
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
    t.index ["plan_item_id"], name: "index_meal_logs_on_plan_item_id"
    t.index ["user_id", "eaten_on"], name: "index_meal_logs_on_user_id_and_eaten_on"
    t.index ["user_id"], name: "index_meal_logs_on_user_id"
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
    t.index ["user_id"], name: "index_profiles_on_user_id", unique: true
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
    t.index ["enabled", "local_time"], name: "index_reminders_on_enabled_and_local_time"
    t.index ["user_id"], name: "index_reminders_on_user_id"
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

  create_table "users", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.citext "email", null: false
    t.string "password_digest", null: false
    t.string "name"
    t.string "time_zone", default: "UTC", null: false
    t.string "unit_system", default: "metric", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["email"], name: "index_users_on_email", unique: true
  end

  create_table "weigh_ins", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.date "measured_on", null: false
    t.decimal "weight_kg", precision: 5, scale: 1, null: false
    t.text "note"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id", "measured_on"], name: "index_weigh_ins_on_user_id_and_measured_on", unique: true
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
    t.index ["plan_item_id"], name: "index_workout_logs_on_plan_item_id"
    t.index ["user_id", "performed_on"], name: "index_workout_logs_on_user_id_and_performed_on"
    t.index ["user_id"], name: "index_workout_logs_on_user_id"
  end

  add_foreign_key "devices", "users"
  add_foreign_key "meal_logs", "plan_items", on_delete: :nullify
  add_foreign_key "meal_logs", "users"
  add_foreign_key "plan_items", "users"
  add_foreign_key "profiles", "users"
  add_foreign_key "reminders", "users"
  add_foreign_key "sessions", "users"
  add_foreign_key "weigh_ins", "users"
  add_foreign_key "workout_logs", "plan_items", on_delete: :nullify
  add_foreign_key "workout_logs", "users"
end
