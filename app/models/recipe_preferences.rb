# What a user tells us so generated recipes only use food they eat and can buy. Stored on the profile as JSON.
class RecipePreferences
  DIETS = %w[none vegetarian vegan pescatarian halal kosher].freeze
  STYLES = %w[keto paleo low_carb high_protein gluten_free eco].freeze
  ALLERGENS = %w[peanuts tree_nuts milk eggs gluten soy fish shellfish sesame].freeze
  EQUIPMENT = %w[oven stove microwave air_fryer blender].freeze
  BUDGETS = %w[low medium high].freeze
  MINUTES = [ 15, 30, 45, 60, 90 ].freeze
  MAX_EXCLUDED = 30

  Invalid = Class.new(StandardError)

  DEFAULTS = { "country" => nil, "diet" => "none", "styles" => [], "allergens" => [], "excluded_foods" => [], "equipment" => EQUIPMENT,
               "max_minutes" => 45, "budget" => "medium", "household" => 1 }.freeze

  def self.for(user) = new(user.profile&.recipe_preferences)

  attr_reader :data

  def initialize(raw)
    @data = DEFAULTS.merge((raw || {}).to_h.stringify_keys.slice(*DEFAULTS.keys))
  end

  def configured? = data["country"].present?

  # Validates and normalises a hash from the API. Raises Invalid with a message naming the field.
  def self.parse(params)
    p = params.to_h.stringify_keys
    out = {}
    out["country"] = p["country"].to_s.strip.first(60).presence or raise Invalid, "country"
    out["diet"] = pick(p["diet"], DIETS, "diet")
    out["styles"] = subset(p["styles"], STYLES, "styles")
    out["allergens"] = subset(p["allergens"], ALLERGENS, "allergens")
    out["equipment"] = subset(p["equipment"], EQUIPMENT, "equipment")
    out["excluded_foods"] = Array(p["excluded_foods"]).map { |f| f.to_s.strip.downcase.first(40) }.reject(&:blank?).uniq
    raise Invalid, "excluded_foods" if out["excluded_foods"].size > MAX_EXCLUDED
    out["max_minutes"] = pick(p["max_minutes"].to_i, MINUTES, "max_minutes")
    out["budget"] = pick(p["budget"], BUDGETS, "budget")
    out["household"] = Integer(p["household"], exception: false)&.then { |n| n.between?(1, 8) ? n : nil } or raise Invalid, "household"
    new(out)
  end

  def self.pick(value, allowed, field) = allowed.include?(value) ? value : raise(Invalid, field)
  def self.subset(value, allowed, field)
    list = Array(value).map(&:to_s).uniq
    list.all? { |v| allowed.include?(v) } ? list : raise(Invalid, field)
  end
  private_class_method :pick, :subset

  def to_h = data
  def method_missing(name, *) = data.key?(name.to_s) ? data[name.to_s] : super
  def respond_to_missing?(name, include_private = false) = data.key?(name.to_s) || super
end
