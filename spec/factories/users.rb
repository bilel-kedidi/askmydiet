FactoryBot.define do
  factory :user do
    sequence(:email) { |n| "user#{n}@example.com" }
    password { "password123" }
    name { Faker::Name.first_name }
    time_zone { "Europe/Paris" }
  end
end
