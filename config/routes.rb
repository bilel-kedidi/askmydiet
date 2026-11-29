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
    resources :nutritionists, only: %i[index show new create edit update] do
      post :impersonate, on: :member
    end
    resources :promos, only: %i[index new create edit update destroy]
    resources :users, only: %i[index show destroy] do
      member do
        get :chat
        patch :plan
        patch :confirm_email
        patch :clear_safety_mode
      end
    end
  end

  # The nutritionists' web area: invite clients by QR code and follow their data.
  namespace :pro do
    get "login", to: "sessions#new"
    post "login", to: "sessions#create"
    delete "logout", to: "sessions#destroy"

    root to: "clients#index"
    resources :invites, only: %i[create show destroy]
    delete "impersonation", to: "impersonations#destroy"
    resources :clients, only: %i[show destroy] do
      get "days/:date", action: :day, on: :member, as: :day
      patch :plan, on: :member
    end
  end

  namespace :api do
    namespace :v1 do
      post "auth/google", to: "google_auths#create"
      delete "auth/logout", to: "sessions#destroy"

      resource :account, only: %i[show update destroy] do
        get :export
      end
      resource :profile, only: %i[show update]
      post "profile/calorie_suggestion", to: "calorie_suggestions#create"
      post "profile/goal_preview", to: "goal_previews#create"

      resources :plan_items
      resource :plan, only: :show
      resources :meal_logs do
        get :photo, on: :member
      end
      post "meal_estimates", to: "meal_estimates#create"
      resources :ai_requests, only: :show
      resources :workout_logs
      resources :weigh_ins
      resources :water_logs, only: %i[index create destroy]
      resources :waist_measurements, only: %i[index create destroy]
      resources :fasts, only: %i[index create destroy] do
        collection do
          get :current
          post :end, action: :end_fast
        end
      end
      resource :energy_balance, only: :show
      resource :steps, only: :show
      resources :challenges, only: %i[index create destroy]
      resource :coach_link, only: %i[show create destroy]
      get "coach_invites/:token", to: "coach_links#preview"
      resource :dashboard, only: :show
      resource :weekly_summary, only: :show, path: "summaries/weekly"
      resource :day_summary, only: :show, path: "summaries/days"
      resources :reminders do
        post :defaults, on: :collection
      end
      resource :subscription, only: :show
      resource :promo, only: :show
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
      get "coach/conversations", to: "coach_conversations#index"
      post "coach/conversations", to: "coach_conversations#create"
      delete "coach/conversations/:id", to: "coach_conversations#destroy_one"
      post "coach/conversation/messages", to: "coach_messages#create"
      get "coach/messages/:id", to: "coach_messages#show"
      get "coach/messages/:id/photo", to: "coach_messages#photo"
      get "coach/usage", to: "coach_usages#show"
      get "coach/proposals/:id", to: "coach_proposals#show"
      post "coach/proposals/:id/accept", to: "coach_proposals#accept"
      post "coach/proposals/:id/reject", to: "coach_proposals#reject"
      resources :recipes, only: %i[index show destroy] do
        resource :photo, controller: "recipe_photos", only: %i[show create destroy]
      end
      resource :recipe_preferences, only: %i[show update]
      resource :recipe_catalog, only: :create
      resources :saved_foods, only: %i[index create update destroy]
      resources :progress_photos, only: %i[index create destroy] do
        get :photo, on: :member
      end
      delete "devices/:token", to: "devices#destroy"
    end
  end
end
