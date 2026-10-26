Rails.application.routes.draw do
  unless Rails.env.production?
    mount Rswag::Api::Engine => "/api-docs"
    mount Rswag::Ui::Engine => "/api-docs"
  end

  get "up" => "rails/health#show", as: :rails_health_check

  namespace :admin do
    get "login", to: "sessions#new"
    post "login", to: "sessions#create"
    delete "logout", to: "sessions#destroy"

    root to: "dashboard#show"
    resources :users, only: %i[index show destroy] do
      member do
        patch :plan
        patch :confirm_email
        patch :clear_safety_mode
      end
    end
  end

  namespace :api do
    namespace :v1 do
      post "auth/signup", to: "registrations#create"
      post "auth/login", to: "sessions#create"
      delete "auth/logout", to: "sessions#destroy"
      post "auth/password_reset", to: "password_resets#create"
      patch "auth/password_reset", to: "password_resets#update"
      post "auth/email_confirmation", to: "email_confirmations#create"
      patch "auth/email_confirmation", to: "email_confirmations#update"

      resource :account, only: %i[show update destroy]
      resource :profile, only: %i[show update]
      post "profile/calorie_suggestion", to: "calorie_suggestions#create"
      post "profile/goal_preview", to: "goal_previews#create"

      resources :plan_items
      resource :plan, only: :show
      resources :meal_logs do
        get :photo, on: :member
      end
      post "meal_estimates", to: "meal_estimates#create"
      resources :workout_logs
      resources :weigh_ins
      resources :water_logs, only: %i[index create destroy]
      resource :dashboard, only: :show
      resource :weekly_summary, only: :show, path: "summaries/weekly"
      resources :reminders
      resource :subscription, only: :show
      get "app_version", to: "app_versions#show"
      post "webhooks/revenuecat", to: "webhooks/revenuecat#create"

      get "health", to: "health#show"
      patch "health", to: "health#update"
      post "health/connect", to: "health#connect"
      delete "health/connection", to: "health#disconnect"
      post "health/sync", to: "health#sync"
      get "health/activity_suggestion", to: "health#activity_suggestion"
      post "health/activity_suggestion/dismiss", to: "health#dismiss_activity_suggestion"
      get "health/pending_exports", to: "health#pending_exports"
      post "health/exported", to: "health#mark_exported"
      resources :devices, only: :create

      get "coach/conversation", to: "coach_conversations#show"
      delete "coach/conversation", to: "coach_conversations#destroy"
      post "coach/conversation/messages", to: "coach_messages#create"
      get "coach/messages/:id", to: "coach_messages#show"
      get "coach/usage", to: "coach_usages#show"
      get "coach/proposals/:id", to: "coach_proposals#show"
      post "coach/proposals/:id/accept", to: "coach_proposals#accept"
      post "coach/proposals/:id/reject", to: "coach_proposals#reject"
      delete "devices/:token", to: "devices#destroy"
    end
  end
end
