require "host_split"

# Only in production, where the real host names exist (development uses localhost for everything).
if Rails.env.production?
  Rails.application.config.middleware.insert_before(
    0, HostSplit,
    api_host: ENV.fetch("API_HOST", "api.askmydiet.com"), web_host: ENV.fetch("WEB_HOST", "app.askmydiet.com")
  )
end
