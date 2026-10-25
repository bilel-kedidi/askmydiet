# Which app versions may talk to this API. The app asks at launch and on returning to the foreground:
# below `min_supported` it must update before continuing; below `latest` it is only offered the update.
# Set per platform, without a deploy: APP_MIN_VERSION_IOS, APP_LATEST_VERSION_IOS, APP_STORE_URL_IOS (and _ANDROID).
class AppVersion
  PLATFORMS = %w[ios android].freeze
  STORE_URLS = {
    "ios" => "https://apps.apple.com/app/id0000000000",
    "android" => "https://play.google.com/store/apps/details?id=com.bilel.coachdiet"
  }.freeze

  def self.for(platform)
    return nil unless PLATFORMS.include?(platform)

    key = platform.upcase
    new(platform: platform,
        min_supported: ENV.fetch("APP_MIN_VERSION_#{key}", "1.0.0"),
        latest: ENV.fetch("APP_LATEST_VERSION_#{key}", "1.0.0"),
        store_url: ENV.fetch("APP_STORE_URL_#{key}", STORE_URLS.fetch(platform)))
  end

  attr_reader :platform, :min_supported, :latest, :store_url

  def initialize(platform:, min_supported:, latest:, store_url:)
    @platform = platform
    @min_supported = min_supported
    @latest = latest
    @store_url = store_url
  end

  def to_h = { platform: platform, min_supported: min_supported, latest: latest, store_url: store_url }

  # Compares dotted numeric versions ("1.10.0" > "1.9.0"); anything unparseable is treated as 0.
  def self.compare(a, b) = parse(a) <=> parse(b)

  def self.parse(version)
    parts = version.to_s.split(".").first(3).map { |p| p[/\A\d+/].to_i }
    parts.fill(0, parts.size...3)
  end
end
