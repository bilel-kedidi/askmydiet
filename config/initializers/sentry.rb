# Error tracking. Does nothing unless SENTRY_DSN is set (so development and tests stay silent).
# Sends only errors: no personal data, no request bodies (the app handles meals, weight and coach chat).
if ENV["SENTRY_DSN"].present?
  Sentry.init do |config|
    config.dsn = ENV["SENTRY_DSN"]
    config.environment = ENV.fetch("SENTRY_ENVIRONMENT", Rails.env)
    config.release = ENV["APP_RELEASE"].presence
    config.breadcrumbs_logger = [ :active_support_logger, :http_logger ]
    config.send_default_pii = false
    config.traces_sample_rate = 0 # errors only; keeps the free quota for bugs

    # Same scrubbing as the Rails logs.
    filter = ActiveSupport::ParameterFilter.new(Rails.application.config.filter_parameters)
    config.before_send = lambda do |event, _hint|
      event.request.data = nil if event.request
      event.request.cookies = nil if event.request
      event.request.query_string = filter.filter(Rack::Utils.parse_query(event.request.query_string.to_s)).to_query if event.request&.query_string.present?
      event
    end
  end
end
