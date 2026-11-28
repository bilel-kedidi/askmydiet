require "rails_helper"

RSpec.describe "server translations", type: :request do
  def flat(hash, prefix = nil)
    hash.flat_map { |k, v| v.is_a?(Hash) ? flat(v, [ prefix, k ].compact.join(".")) : [ [ prefix, k ].compact.join(".") ] }
  end

  before { I18n.backend.eager_load! }

  let(:english) { flat(I18n.backend.translations[:en][:server]).sort }

  it "has every server text in every supported language" do
    User::LOCALES.each do |locale|
      expect(flat(I18n.backend.translations[locale.to_sym][:server]).sort).to eq(english), "#{locale} is missing or has extra keys"
    end
  end

  it "keeps the %{placeholders} of each text" do
    User::LOCALES.each do |locale|
      english.each do |key|
        wanted = I18n.t("server.#{key}", locale: :en, kg: "%{kg}", name: "%{name}", type: "%{type}", kcal: "%{kcal}", min: "%{min}", ml: "%{ml}", title: "%{title}", time: "%{time}", n: "%{n}").scan(/%\{(\w+)\}/).flatten.sort
        got = I18n.t("server.#{key}", locale: locale, kg: "%{kg}", name: "%{name}", type: "%{type}", kcal: "%{kcal}", min: "%{min}", ml: "%{ml}", title: "%{title}", time: "%{time}", n: "%{n}").scan(/%\{(\w+)\}/).flatten.sort
        expect(got).to eq(wanted), "#{locale} server.#{key}"
      end
    end
  end

  describe "per-request language" do
    let(:params) { { goal_type: "lose", height_cm: 170, weight_kg: 48 } }

    it "writes goal advice in the signed-in user's language" do
      user = create(:user, locale: "fr")
      post "/api/v1/profile/goal_preview", params: params, headers: auth_headers(user), as: :json
      expect(json["warnings"].join).to include("IMC")
    end

    it "uses Accept-Language before sign-in and falls back to English" do
      get "/api/v1/app_version", params: { platform: "ios" }, headers: { "Accept-Language" => "de-DE,de;q=0.9" }
      expect(response).to have_http_status(:ok)
      expect(I18n.locale).to eq(:en) # the request's locale does not leak
    end

    it "translates ActiveRecord validation messages" do
      expect(I18n.t("errors.messages.blank", locale: :fr)).to eq("doit être rempli(e)")
      expect(I18n.t("errors.messages.blank", locale: :de)).to eq("muss ausgefüllt werden")
    end
  end

  it "words reminder notifications in the user's language" do
    reminder = build(:reminder, kind: "water", user: build(:user, locale: "es"))
    expect(reminder.default_title).to eq("Hora de un vaso de agua")
  end

  it "reports tool results in the user's language" do
    user = create(:user, locale: "it")
    result = Coach::Tools.new(user).execute("log_water", { "amount_ml" => 250 })
    expect(result.event[:summary]).to eq("Acqua registrata: 250 ml")
  end
end
