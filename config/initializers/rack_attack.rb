# Throttles in front of the app, per client IP (and per email for sign-in style endpoints). The controllers keep their
# own finer limits (e.g. coach messages per user); these stop floods and credential guessing before they reach Rails.
# Counters live in the Rails cache (Solid Cache in production, shared by all processes).
class Rack::Attack
  LIMITS = {
    overall: [ Integer(ENV.fetch("THROTTLE_OVERALL_PER_5_MIN", 300)), 5.minutes ],
    signup: [ Integer(ENV.fetch("THROTTLE_SIGNUP_PER_HOUR", 10)), 1.hour ],
    login_ip: [ Integer(ENV.fetch("THROTTLE_LOGIN_PER_5_MIN", 20)), 5.minutes ],
    login_email: [ 8, 5.minutes ],
    export: [ 5, 1.hour ], # builds the whole data export
    mail: [ 5, 1.hour ], # password reset and email confirmation, both send email
    preview: [ Integer(ENV.fetch("THROTTLE_PREVIEW_PER_5_MIN", 120)), 5.minutes ] # public goal preview, used before sign-up
  }.freeze

  self.enabled = !Rails.env.test?
  cache.store = ActiveSupport::Cache::MemoryStore.new if Rails.env.test?

  def self.client_ip(request) = (request.env["action_dispatch.remote_ip"] || request.ip).to_s
  def self.email_of(request) = request.params["email"].to_s.strip.downcase.presence || request.params.dig("user", "email").to_s.strip.downcase.presence

  safelist("health check") { |req| req.path == "/up" }

  throttle("overall/ip", limit: LIMITS[:overall][0], period: LIMITS[:overall][1]) { |req| client_ip(req) }

  throttle("signup/ip", limit: LIMITS[:signup][0], period: LIMITS[:signup][1]) do |req|
    client_ip(req) if req.post? && req.path == "/api/v1/auth/signup"
  end

  throttle("goal_preview/ip", limit: LIMITS[:preview][0], period: LIMITS[:preview][1]) do |req|
    client_ip(req) if req.post? && req.path == "/api/v1/profile/goal_preview"
  end

  throttle("login/ip", limit: LIMITS[:login_ip][0], period: LIMITS[:login_ip][1]) do |req|
    client_ip(req) if req.post? && req.path == "/api/v1/auth/login"
  end

  throttle("admin_login/ip", limit: LIMITS[:login_ip][0], period: LIMITS[:login_ip][1]) do |req|
    client_ip(req) if req.post? && req.path == "/admin/login"
  end

  throttle("pro_login/ip", limit: LIMITS[:login_ip][0], period: LIMITS[:login_ip][1]) do |req|
    client_ip(req) if req.post? && req.path == "/pro/login"
  end

  throttle("login/email", limit: LIMITS[:login_email][0], period: LIMITS[:login_email][1]) do |req|
    email_of(req) if req.post? && req.path == "/api/v1/auth/login"
  end

  MAIL_PATHS = %w[/api/v1/auth/password_reset /api/v1/auth/email_confirmation].freeze

  throttle("mail/ip", limit: LIMITS[:mail][0], period: LIMITS[:mail][1]) do |req|
    client_ip(req) if req.post? && MAIL_PATHS.include?(req.path)
  end

  throttle("mail/email", limit: LIMITS[:mail][0], period: LIMITS[:mail][1]) do |req|
    email_of(req) if req.post? && MAIL_PATHS.include?(req.path)
  end

  throttle("export/ip", limit: LIMITS[:export][0], period: LIMITS[:export][1]) do |req|
    client_ip(req) if req.get? && req.path == "/api/v1/account/export"
  end

  self.throttled_responder = lambda do |request|
    retry_after = (request.env["rack.attack.match_data"] || {})[:period].to_i
    body = { error: { code: "rate_limited", message: "Too many requests. Please try again later.", details: { retry_after: retry_after } } }
    [ 429, { "Content-Type" => "application/json", "Retry-After" => retry_after.to_s }, [ body.to_json ] ]
  end
end
