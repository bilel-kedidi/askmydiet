# Server-side feature flags, so a feature can ship dark and be opened gradually without an app release.
# Each flag is an environment variable: unset or "off" = nobody, "on" = everybody, anything else = a comma-separated
# list of account emails (your own and testers'). The app asks for the result through GET /subscription -> features.
#
#   FEATURE_RECIPE_CATALOG=you@example.com,tester@example.com   # only these accounts
#   FEATURE_RECIPE_CATALOG=on                                   # everyone
module Features
  FLAGS = %i[recipe_catalog].freeze

  def self.enabled?(flag, user)
    raise ArgumentError, "unknown feature #{flag}" unless FLAGS.include?(flag)

    value = ENV.fetch("FEATURE_#{flag.to_s.upcase}", "off").strip.downcase
    case value
    when "", "off", "false", "0" then false
    when "on", "true", "1" then true
    else user.present? && value.split(",").map(&:strip).include?(user.email.to_s.downcase)
    end
  end
end
