source "https://rubygems.org"

# Bundle edge Rails instead: gem "rails", github: "rails/rails", branch: "main"
gem "rails", "~> 8.1.4"
# Use postgresql as the database for Active Record
gem "pg", "~> 1.1"
# Use the Puma web server [https://github.com/puma/puma]
gem "puma", ">= 5.0"
# Build JSON APIs with ease [https://github.com/rails/jbuilder]
# gem "jbuilder"

# Use Active Model has_secure_password [https://guides.rubyonrails.org/active_model_basics.html#securepassword]
# gem "bcrypt", "~> 3.1.7"

# Windows does not include zoneinfo files, so bundle the tzinfo-data gem
gem "tzinfo-data", platforms: %i[ windows jruby ]

# Use the database-backed adapters for Rails.cache, Active Job, and Action Cable
gem "solid_cache"
gem "solid_queue"
gem "solid_cable"

# Reduces boot times through caching; required in config/boot.rb
gem "bootsnap", require: false
gem "bcrypt", "~> 3.1"
gem "alba", "~> 3.5"
gem "rack-cors"
gem "rack-attack"
gem "rqrcode", "~> 3.1" # nutritionist invite QR codes
gem "rswag-api"
gem "rswag-ui"

# Use Active Storage variants [https://guides.rubyonrails.org/active_storage_overview.html#transforming-images]
gem "image_processing", "~> 1.2"

# Use Rack CORS for handling Cross-Origin Resource Sharing (CORS), making cross-origin Ajax possible
# gem "rack-cors"

# Loads .env in development only (never in test, so specs can't reach the real API; production uses real env vars).
gem "dotenv-rails", "~> 3.1", groups: [ :development ]

group :development, :test do
  gem "rspec-rails", "~> 7.0"
  gem "rswag-specs"
  gem "factory_bot_rails"
  gem "faker"
  gem "shoulda-matchers"
  # See https://guides.rubyonrails.org/debugging_rails_applications.html#debugging-with-the-debug-gem
  gem "debug", platforms: %i[ mri windows ], require: "debug/prelude"

  # Audits gems for known security defects (use config/bundler-audit.yml to ignore issues)
  gem "bundler-audit", require: false

  # Static analysis for security vulnerabilities [https://brakemanscanner.org/]
  gem "brakeman", require: false

  # Omakase Ruby styling [https://github.com/rails/rubocop-rails-omakase/]
  gem "rubocop-rails-omakase", require: false
end

gem "anthropic", "~> 2.16"

gem "aws-sdk-s3", "~> 1.235", require: false

gem "rails-i18n", "~> 8.1"

gem "csv", "~> 3.3"

# Error tracking (Sentry free plan). Off unless SENTRY_DSN is set.
gem "sentry-ruby"
gem "sentry-rails"
gem "stackprof"

