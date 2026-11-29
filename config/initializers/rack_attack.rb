# Throttles in front of the app. Signed-in API traffic is counted per token (mobile carriers put many users behind one
# IP), everything else per client IP, and one higher per-IP ceiling covers it all. The controllers keep their
# own finer limits (e.g. coach messages per user); these stop floods and credential guessing before they reach Rails.
# Counters live in the Rails cache (Solid Cache in production, shared by all processes).
class Rack::Attack
  LIMITS = {
    overall: [ Integer(ENV.fetch("THROTTLE_OVERALL_PER_5_MIN", 300)), 5.minutes ], # per token, or per IP when signed out
    coach_poll: [ Integer(ENV.fetch("THROTTLE_COACH_POLL_PER_5_MIN", 1200)), 5.minutes ], # the app polls replies and AI requests
    # Per IP whatever the token says: tokens are not verified here, so made-up ones must not buy unlimited requests.
    ip_ceiling: [ Integer(ENV.fetch("THROTTLE_IP_CEILING_PER_5_MIN", 3000)), 5.minutes ],
    login_ip: [ Integer(ENV.fetch("THROTTLE_LOGIN_PER_5_MIN", 20)), 5.minutes ],
    export: [ 5, 1.hour ], # builds the whole data export
    preview: [ Integer(ENV.fetch("THROTTLE_PREVIEW_PER_5_MIN", 120)), 5.minutes ] # public goal preview, used before sign-up
  }.freeze

  self.enabled = !Rails.env.test?
  cache.store = ActiveSupport::Cache::MemoryStore.new if Rails.env.test?

  def self.client_ip(request) = (request.env["action_dispatch.remote_ip"] || request.ip).to_s
  def self.email_of(request) = request.params["email"].to_s.strip.downcase.presence || request.params.dig("user", "email").to_s.strip.downcase.presence

  # A digest of the API credential, or nil when the request carries none.
  def self.token_key(request)
    credential = request.get_header("HTTP_AUTHORIZATION").to_s
    return unless request.path.start_with?("/api/v1/") && credential.match?(/\A(Bearer|Token) \S/i)

    Digest::SHA256.hexdigest(credential)
  end

  # A coach reply being written, or a background estimate or recipe batch.
  POLL_PATH = %r{\A/api/v1/(coach/messages|ai_requests)/[^/]+\z}
  def self.poll?(request) = request.get? && request.path.match?(POLL_PATH) && !token_key(request).nil?

  safelist("health check") { |req| req.path == "/up" }

  throttle("ceiling/ip", limit: LIMITS[:ip_ceiling][0], period: LIMITS[:ip_ceiling][1]) { |req| client_ip(req) }

  throttle("overall/ip", limit: LIMITS[:overall][0], period: LIMITS[:overall][1]) { |req| client_ip(req) unless token_key(req) }

  throttle("overall/token", limit: LIMITS[:overall][0], period: LIMITS[:overall][1]) do |req|
    token_key(req) unless poll?(req)
  end

  # Polls have their own budget, so a long wait can't use up the requests the rest of the app needs.
  throttle("coach_poll/token", limit: LIMITS[:coach_poll][0], period: LIMITS[:coach_poll][1]) do |req|
    token_key(req) if poll?(req)
  end

  throttle("goal_preview/ip", limit: LIMITS[:preview][0], period: LIMITS[:preview][1]) do |req|
    client_ip(req) if req.post? && req.path == "/api/v1/profile/goal_preview"
  end

  throttle("login/ip", limit: LIMITS[:login_ip][0], period: LIMITS[:login_ip][1]) do |req|
    client_ip(req) if req.post? && req.path == "/api/v1/auth/google"
  end

  throttle("admin_login/ip", limit: LIMITS[:login_ip][0], period: LIMITS[:login_ip][1]) do |req|
    client_ip(req) if req.post? && req.path == "/admin/login"
  end

  throttle("pro_login/ip", limit: LIMITS[:login_ip][0], period: LIMITS[:login_ip][1]) do |req|
    client_ip(req) if req.post? && req.path == "/pro/login"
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
