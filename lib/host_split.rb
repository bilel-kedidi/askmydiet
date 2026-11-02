# One Rails app answers on two host names, and each only serves its own part:
#
#   api.askmydiet.com   the JSON API the phone app talks to (/api, plus /up for health checks)
#   app.askmydiet.com   the web pages: the nutritionists' area (/pro) and the owner's back office (/admin)
#
# Anything else on a host is a 404, so for example /admin can't be reached through the API host, and the API can't be
# probed through the web host. (The marketing site, www.askmydiet.com, is a separate static site: see website/.)
# Hosts come from API_HOST and WEB_HOST. Other host names are left to config.hosts.
class HostSplit
  API_PREFIXES = %w[/api /up].freeze
  WEB_PREFIXES = %w[/pro /admin /up].freeze

  def initialize(app, api_host:, web_host:)
    @app = app
    @api_host = api_host
    @web_host = web_host
  end

  def call(env)
    host = env["HTTP_HOST"].to_s.split(":").first.to_s.downcase
    path = env["PATH_INFO"].to_s
    return not_found if host == @api_host && !prefixed?(path, API_PREFIXES)
    return redirect_to_pro if host == @web_host && path == "/"
    return not_found if host == @web_host && !prefixed?(path, WEB_PREFIXES)

    @app.call(env)
  end

  private

  def prefixed?(path, prefixes) = prefixes.any? { |p| path == p || path.start_with?("#{p}/") }

  def not_found = [ 404, { "content-type" => "application/json" }, [ '{"error":{"code":"not_found","message":"Not found"}}' ] ]

  def redirect_to_pro = [ 302, { "location" => "/pro", "content-type" => "text/plain" }, [ "" ] ]
end
