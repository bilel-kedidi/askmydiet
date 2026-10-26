require "rails_helper"

RSpec.describe Coach::LanguageDetector do
  {
    "en" => [ "I skipped my run today", "What should I eat for dinner?" ],
    "fr" => [ "Bonjour, j'ai mangé 50g de biscuit sans sucre", "tu peux les ajouter dans ma collation", "Je n'ai pas fait de sport aujourd'hui" ],
    "de" => [ "Ich habe heute Pizza gegessen", "Kannst du meinen Plan ändern? Ich habe keine Zeit" ],
    "es" => [ "Hoy comí pasta y fui a caminar", "¿Puedes cambiar mi plan? No tengo tiempo" ],
    "it" => [ "Oggi ho mangiato una pizza e sono andato a correre", "Ciao, voglio perdere peso" ],
    "tr" => [ "Bugün yürüyüş yaptım ve salata yedim", "Merhaba, kilo vermek istiyorum" ],
    "uk" => [ "Сьогодні я з'їв яблуко і йогурт", "Привіт, хочу схуднути" ]
  }.each do |locale, texts|
    texts.each do |text|
      it "recognises #{locale}: #{text}" do
        expect(described_class.detect(text)).to eq(locale)
      end
    end
  end

  it "gives up on very short or ambiguous text" do
    expect(described_class.detect("ok")).to be_nil
    expect(described_class.detect("")).to be_nil
    expect(described_class.detect("12345 kg")).to be_nil
  end

  it "tells the model which language to answer in, when it is clear" do
    user = create(:user, locale: "en")
    expect(Coach::ContextBuilder.new(user, reply_language: "fr").call).to include("Reply in French.")
    expect(Coach::ContextBuilder.new(user).call).to include("if unsure, reply in English")
  end
end
