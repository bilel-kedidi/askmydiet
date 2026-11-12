require "rails_helper"

RSpec.describe Features do
  let(:user) { create(:user, email: "me@example.com") }

  def with_flag(value)
    old = ENV["FEATURE_RECIPE_CATALOG"]
    value.nil? ? ENV.delete("FEATURE_RECIPE_CATALOG") : ENV["FEATURE_RECIPE_CATALOG"] = value
    yield
  ensure
    old.nil? ? ENV.delete("FEATURE_RECIPE_CATALOG") : ENV["FEATURE_RECIPE_CATALOG"] = old
  end

  it "is off unless set" do
    with_flag(nil) { expect(described_class.enabled?(:recipe_catalog, user)).to be false }
    with_flag("off") { expect(described_class.enabled?(:recipe_catalog, user)).to be false }
  end

  it "is on for everybody with 'on'" do
    with_flag("on") { expect(described_class.enabled?(:recipe_catalog, user)).to be true }
  end

  it "is on only for the listed emails otherwise" do
    with_flag("ME@example.com, other@example.com") do
      expect(described_class.enabled?(:recipe_catalog, user)).to be true
      expect(described_class.enabled?(:recipe_catalog, create(:user))).to be false
    end
  end

  it "rejects unknown flags" do
    expect { described_class.enabled?(:nope, user) }.to raise_error(ArgumentError)
  end
end
