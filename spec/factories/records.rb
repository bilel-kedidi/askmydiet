FactoryBot.define do
  factory :plan_item do
    user
    kind { "meal" }
    title { "Lunch" }
    time_of_day { "12:30" }
    target_calories { 600 }
  end

  factory :meal_log do
    user
    meal_type { "lunch" }
    name { "Chicken salad" }
    calories { 550 }
  end

  factory :workout_log do
    user
    workout_type { "run" }
    duration_min { 30 }
  end

  factory :weigh_in do
    user
    weight_kg { 82.4 }
  end
end

FactoryBot.define do
  factory :reminder do
    user
    kind { "meal" }
    local_time { "12:30" }
  end

  factory :device do
    user
    sequence(:expo_push_token) { |n| "ExponentPushToken[token#{n}]" }
  end
end

FactoryBot.define do
  factory :water_log do
    user
    amount_ml { 250 }
  end
end

FactoryBot.define do
  factory :daily_activity do
    user
    date { Date.current }
    steps { 5000 }
    source { "apple_health" }
  end
end
