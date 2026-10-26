module Coach
  # A small, dependency-free guess of which supported language a short chat message is in (en fr uk de es it tr).
  # Used to tell weaker models explicitly which language to answer in; nil when the message is too short or ambiguous,
  # in which case the user's preferred language is used. Not a general language identifier.
  module LanguageDetector
    STOPWORDS = {
      "en" => %w[the and is are was were i you my me it to of in for with that this have has what how not do does did a an but on at can will we they],
      "fr" => %w[le la les un une des et est sont je tu il nous vous ils mon ma mes pour dans que qui pas ne avec sur ce cette j'ai suis ai mangé bonjour salut merci du de au aux comme mais peux],
      "de" => %w[der die das und ist sind ich du er wir ihr nicht ein eine mit für auf dass was wie habe hab heute bin mein meine zu im den dem von auch aber noch],
      "es" => %w[el la los las un una y es son yo tú tu mi mis para en que qué con no por como pero hoy he hola gracias estoy tengo quiero muy del al se],
      "it" => %w[il lo la i gli le un una e è sono io tu mio mia per in che con non come ma oggi ho ciao grazie sto voglio molto del della di da al si],
      "tr" => %w[ve bir bu şu için ben sen ne ama çok bugün yedim içtim yaptım merhaba teşekkürler evet hayır değil gibi daha kadar ile mi mı mu],
      "uk" => %w[і й та це що як я ти мій моя для не на з до але сьогодні привіт дякую їв їла випив випила хочу дуже]
    }.transform_values(&:to_set).freeze

    ACCENTS = {
      "fr" => /[àâçéèêëîïôœùûÿ]/, "de" => /[äöüß]/, "es" => /[ñ¿¡áíóú]/, "it" => /[àèéìòù]/, "tr" => /[ğışçöü]/
    }.freeze

    def self.detect(text)
      text = text.to_s.downcase.unicode_normalize(:nfc)
      letters = text.scan(/\p{L}/)
      return nil if letters.size < 3

      return "uk" if text.scan(/\p{Cyrillic}/).size > letters.size / 2

      words = text.scan(/[\p{L}']+/)
      scores = STOPWORDS.except("uk").transform_values { |set| words.count { |w| set.include?(w) } }
      ACCENTS.each { |locale, re| scores[locale] += 1 if text.match?(re) }
      scores["tr"] += 2 if text.match?(/[ğış]/) # letters only Turkish uses
      scores["es"] += 2 if text.match?(/[ñ¿¡]/)
      scores["de"] += 2 if text.match?(/ß/)

      best, top = scores.max_by { |_, v| v }
      second = scores.values.sort.reverse[1].to_i
      top >= 1 && top > second ? best : nil
    end
  end
end
