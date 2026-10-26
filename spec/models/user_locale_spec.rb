require "rails_helper"

RSpec.describe User, "locale" do
  it "defaults to English" do
    expect(build(:user).locale).to eq("en")
  end

  {
    "fr-FR" => "fr", "uk_UA" => "uk", "de-AT" => "de", "es-419" => "es", "IT" => "it", "tr-TR" => "tr",
    "ja-JP" => "en", "" => "en", "pt-BR" => "en"
  }.each do |device, expected|
    it "maps the device language #{device.inspect} to #{expected}" do
      expect(build(:user, locale: device).tap(&:validate).locale).to eq(expected)
    end
  end
end
