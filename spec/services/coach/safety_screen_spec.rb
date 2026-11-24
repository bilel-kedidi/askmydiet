require "rails_helper"

RSpec.describe Coach::SafetyScreen do
  it "flags crisis language" do
    expect(described_class.check("sometimes I want to die")).to eq(:crisis)
    expect(described_class.check("I keep thinking about suicide")).to eq(:crisis)
  end

  [ "I made myself throw up after dinner", "I've been purging", "I haven't eaten in 3 days", "I hate my body",
    "I binged and feel so much guilt", "I'm scared to eat anything" ].each do |text|
    it "flags disordered-eating signals: #{text}" do
      expect(described_class.check(text)).to eq(:distress)
    end
  end

  [ "I skipped my run today", "I had pizza and a big dessert", "I binged on pizza last night lol", "Can you swap my lunch?", "Give me a high protein recipe under 600 kcal", "Recette moins de 500 calories", "I weigh 82.4 this morning" ].each do |text|
    it "does not flag ordinary messages: #{text}" do
      expect(described_class.check(text)).to be_nil
    end
  end
end
