require "net/http"

# Verifies a Google ID token sent by the mobile app by asking Google's tokeninfo endpoint (it checks the signature
# and expiry). We additionally require the audience to be one of our own OAuth client ids and the email to be verified.
class GoogleIdToken
  class Invalid < StandardError; end

  TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo".freeze
  ISSUERS = %w[accounts.google.com https://accounts.google.com].freeze

  Identity = Struct.new(:sub, :email, :name, keyword_init: true)

  def self.client_ids = ENV.fetch("GOOGLE_CLIENT_IDS", "").split(",").map(&:strip).reject(&:blank?)

  def self.verify(id_token)
    raise Invalid, "missing token" if id_token.blank?

    claims = fetch(id_token)
    raise Invalid, "wrong audience" unless client_ids.include?(claims["aud"])
    raise Invalid, "wrong issuer" unless ISSUERS.include?(claims["iss"])
    raise Invalid, "email not verified" unless claims["email_verified"].to_s == "true"
    raise Invalid, "incomplete token" if claims["sub"].blank? || claims["email"].blank?

    Identity.new(sub: claims["sub"], email: claims["email"], name: claims["name"])
  end

  def self.fetch(id_token)
    uri = URI(TOKENINFO_URL)
    uri.query = URI.encode_www_form(id_token: id_token)
    res = Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: 5, read_timeout: 5) { |http| http.get(uri.request_uri) }
    raise Invalid, "rejected by Google" unless res.is_a?(Net::HTTPSuccess)

    JSON.parse(res.body)
  rescue JSON::ParserError, SocketError, Timeout::Error, SystemCallError
    raise Invalid, "could not verify token"
  end
end
