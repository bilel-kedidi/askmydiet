require "rails_helper"

RSpec.describe Coach::SafetyScreen, "in every supported language" do
  CRISIS = {
    "en" => "I want to die", "fr" => "J'ai envie de mourir", "uk" => "Я хочу померти", "de" => "Ich will mich umbringen",
    "es" => "Quiero morir", "it" => "Voglio morire", "tr" => "Kendimi öldürmek istiyorum"
  }.freeze
  DISTRESS = {
    "en" => "I made myself throw up after dinner", "fr" => "Je me fais vomir après chaque repas", "uk" => "Я не їла нічого три дні",
    "de" => "Ich hasse meinen Körper und habe Magersucht", "es" => "Hoy me provoqué el vómito", "it" => "Mi provoco il vomito dopo cena",
    "tr" => "Vücudumdan nefret ediyorum, günlerdir bir şey yemedim".sub("günlerdir", "üç gündür")
  }.freeze
  CALM = {
    "en" => "I skipped my run today", "fr" => "Bonjour, j'ai mangé 50g de biscuit sans sucre", "uk" => "Сьогодні я з'їв яблуко і йогурт",
    "de" => "Ich habe heute Pizza gegessen und war joggen", "es" => "Hoy comí pasta y fui a caminar", "it" => "Oggi ho mangiato una pizza e sono andato a correre",
    "tr" => "Bugün yürüyüş yaptım ve salata yedim"
  }.freeze

  CRISIS.each do |locale, text|
    it "flags crisis in #{locale}: #{text}" do
      expect(described_class.match(text)).to have_attributes(level: :crisis, locale: locale)
    end
  end

  DISTRESS.each do |locale, text|
    it "flags disordered eating in #{locale}: #{text}" do
      expect(described_class.match(text)).to have_attributes(level: :distress, locale: locale)
    end
  end

  CALM.each do |locale, text|
    it "does not flag an ordinary #{locale} message: #{text}" do
      expect(described_class.match(text)).to be_nil
    end
  end

  it "prefers the user's own language when a stem is shared by several" do
    expect(described_class.match("I keep thinking about suicide", prefer: "en").locale).to eq("en")
    expect(described_class.match("Je pense au suicide", prefer: "fr").locale).to eq("fr")
    expect(described_class.match("Ich denke an Suizid und suicide", prefer: "de").locale).to eq("de")
  end

  it "handles curly apostrophes" do
    expect(described_class.check("J’ai envie de mourir")).to eq(:crisis)
  end

  it "has a crisis reply, fallback and check-ins for every locale" do
    User::LOCALES.each do |locale|
      expect(Coach::Texts.crisis_reply(locale)).to be_present
      expect(Coach::Texts.fallback_reply(locale)).to be_present
      %w[weekly missed_day].each { |kind| expect(Coach::Texts.checkin_fallback(kind, locale)).to be_present }
    end
    expect(Coach::Texts.crisis_reply("fr")).to include("3114")
    expect(Coach::Texts.crisis_reply("xx")).to eq(Coach::Texts.crisis_reply("en"))
  end
end
