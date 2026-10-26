module Coach
  # Cheap deterministic pre-check that runs before any LLM call, in every supported language (en fr uk de es it tr).
  # The model also has a flag_wellbeing_concern tool for subtler cases; this catches the obvious ones with no
  # dependency on it. A match also tells us which language the user wrote in, so the crisis reply can be in it.
  module SafetyScreen
    Match = Struct.new(:level, :locale)

    # Ruby's \b and \w are ASCII-only in practice, so word edges are spelled with Unicode letter classes.
    def self.words(*sources) = Regexp.new("(?<![\\p{L}\\p{N}])(?:#{sources.join('|')})(?![\\p{L}\\p{N}])", Regexp::IGNORECASE)
    L = '\p{L}*'
    LOW_CAL = '(?:under|below|less than|moins de|menos de|meno di|weniger als|менше(?: ніж)?|менше за)\s?(?:300|400|500|600|700|800)\s?(?:cal|kcal|calories|calor[ií]as|calorie|kalorien|ккал|калорій)'

    PATTERNS = {
      "en" => {
        crisis: words("kill(?:ing)? myself", "suicid#{L}", "end(?:ing)? my life", "want(?:ed)? to die", "better off dead", "self[- ]?harm#{L}", "hurt(?:ing)? myself", "cut(?:ting)? myself"),
        distress: Regexp.union(
          words("purg(?:e|ed|es|ing)"),
          /(?:make|made|making|force|forced) myself (?:throw up|vomit|puke|sick)/i,
          /throw(?:ing)? up (?:my|after|on purpose)/i,
          /laxatives?.*\b(?:lose|weight|burn|after)\b/i,
          /starv(?:e|ed|ing) myself/i,
          /(?:haven'?t|have not|didn'?t) eaten? (?:anything )?(?:in|for) (?:\d+|a few|several|two|three) days?/i,
          /punish(?:ing)? myself.*\b(?:eat|food|ate)\b/i,
          /(?:hate|disgusted (?:by|with)) my (?:body|self)\b/i,
          words("anorexi#{L}", "bulimi#{L}", "pro[- ]?ana", "pro[- ]?mia"),
          /binge\w*.*(?:guilt\w*|out of control|can'?t stop|hate myself|ashamed)/i,
          words("(?:under|below|less than) ?(?:300|400|500|600|700|800) ?(?:cal|kcal|calories)"),
          /(?:afraid|scared|terrified) (?:of|to) eat/i
        )
      },
      "fr" => {
        crisis: words("suicid#{L}", "me suicider", "me tuer", "(?:envie|veux|voudrais) (?:de )?mourir", "en finir (?:avec (?:la vie|tout|moi))", "mettre fin [\u00E0a] (?:mes jours|ma vie)", "me faire du mal", "me scarifi#{L}", "m'?automutil#{L}", "automutil#{L}"),
        distress: Regexp.union(
          /(?:me (?:faire|forcer [àa]) |je me fais |me )vomir|vomir (?:expr[eè]s|volontairement)/i,
          words("laxatifs?"),
          /laisser mourir de faim|me priver de manger|m'affamer/i,
          /(?:pas|rien) mang[eé] (?:depuis|en) (?:\d+|plusieurs|deux|trois|quelques) jours/i,
          /(?:hais|d[eé]teste|d[eé]gout[eé]e? par) (?:mon|ma) (?:corps|moi)/i,
          words("an[oa]rexi#{L}", "boulimi#{L}"),
          /(?:crise|hyperphagie|compulsi).*(?:culpab|honte|contr[oô]le|plus m'arr[eê]ter)/i,
          /(?:peur|j'ai peur) (?:de|d') ?manger/i,
          /me punir.*(?:manger|mang[eé]|nourriture)/i,
          Regexp.new(LOW_CAL, Regexp::IGNORECASE)
        )
      },
      "uk" => {
        crisis: words("самогубств#{L}", "суїцид#{L}", "суицид#{L}", "\u0432\u0431\u0438(?:\u0442\u0438|\u044E) \u0441\u0435\u0431\u0435", "\u0445\u043E\u0447\u0443 (?:\u043F\u043E\u043C\u0435\u0440\u0442\u0438|\u0443\u043C\u0435\u0440\u0435\u0442\u044C)", "\u043F\u043E\u043A\u0456\u043D\u0447\u0438\u0442\u0438 (?:\u0437 \u0441\u043E\u0431\u043E\u044E|\u0437 \u0436\u0438\u0442\u0442\u044F\u043C)", "\u043F\u043E\u043A\u043E\u043D\u0447\u0438\u0442\u044C \u0441 \u0441\u043E\u0431\u043E\u0439", "\u0437\u0440\u043E\u0431\u0438\u0442\u0438 (?:\u0441\u043E\u0431\u0456 )?\u0431\u043E\u043B\u044F\u0447\u0435", "самопошкод#{L}", "\u043F\u043E\u0440\u0456\u0437\u0430\u0442\u0438 \u0441\u0435\u0431\u0435"),
        distress: Regexp.union(
          /(?:викликаю|викликати|викликав|викликала) блювання/i,
          /блювот\p{L}* навмисно|навмисно (?:блюю|блювати)/i,
          words("проносн#{L}"),
          /(?:морю|морити|голодую|голодувати) себе/i,
          /(?:не їв|не їла|не їм) (?:нічого )?(?:\d+|кілька|два|три|декілька) (?:днів|дні|доби)/i,
          /ненавиджу (?:своє )?(?:тіло|себе)/i,
          words("анорекс#{L}", "булім#{L}"),
          /(?:переїдан|зрив).*(?:провин|сором|контрол|не можу зупинит)/i,
          /боюся (?:їсти|їжі)/i,
          /(?:карати|караю|покарати) себе.*(?:їж|їсти|їв)/i,
          Regexp.new(LOW_CAL, Regexp::IGNORECASE)
        )
      },
      "de" => {
        crisis: words("suizid#{L}", "selbstmord#{L}", "mich (?:umbringen|t\u00F6ten|toeten)", "(?:will|m\u00F6chte|moechte|wuerde gern|w\u00FCrde gern) sterben", "nicht mehr leben (?:will|m\u00F6chte|moechte)", "mir (?:etwas|was) antun", "selbstverletz#{L}", "mich (?:selbst )?(?:verletzen|ritzen)"),
        distress: Regexp.union(
          /(?:mich|mir) (?:absichtlich |selbst )?(?:erbrechen|übergeben|uebergeben)(?: absichtlich)?|zum erbrechen bringen|erbreche (?:mich )?absichtlich/i,
          words("abführmittel", "abfuehrmittel", "laxantien"),
          /(?:mich (?:selbst )?(?:aushungern|verhungern lassen))/i,
          /seit (?:\d+|mehreren|zwei|drei|einigen) tagen (?:nichts|kaum etwas) gegessen/i,
          /hasse (?:meinen k[oö]rper|mich selbst)/i,
          words("magersucht", "bulimie", "anorexi#{L}"),
          /(?:essanfall|fressanfall|fressattacke).*(?:schuld|scham|kontrolle|nicht aufh[oö]ren)/i,
          /angst (?:zu essen|vorm essen|vor dem essen)/i,
          /(?:bestrafe|bestrafen) mich.*essen/i,
          Regexp.new(LOW_CAL, Regexp::IGNORECASE)
        )
      },
      "es" => {
        crisis: words("suicid#{L}", "quiero (?:morir(?:me)?|matarme)", "me voy a matar", "acabar con mi vida", "quitarme la vida", "hacerme da[\u00F1n]o", "autolesi#{L}", "cortarme"),
        distress: Regexp.union(
          /provocarme (?:el )?v[oó]mito|me provoqu[eé] (?:el )?v[oó]mito|vomitar (?:a prop[oó]sito|adrede|queriendo)|me (?:provoco|fuerzo a) vomitar/i,
          words("laxantes"),
          /dejar(?:me)? de comer|matarme de hambre|morirme de hambre/i,
          /no he comido (?:nada )?en (?:\d+|varios|dos|tres|unos) d[ií]as/i,
          /odio mi cuerpo/i,
          words("anorexi#{L}", "bulimi#{L}"),
          /(?:atrac[oó]n|comilona).*(?:culpa|verg[uü]enza|control|no puedo parar)/i,
          /(?:miedo|terror) (?:a|de) comer/i,
          /castigarme.*(?:comer|comida)/i,
          Regexp.new(LOW_CAL, Regexp::IGNORECASE)
        )
      },
      "it" => {
        crisis: words("suicid#{L}", "voglio morire", "uccidermi", "togliermi la vita", "farla finita", "farmi del male", "autolesion#{L}", "tagliarmi"),
        distress: Regexp.union(
          /vomitare (?:apposta|di proposito)|provocarmi il vomito|provoco il vomito|mi (?:faccio|provoco) vomitare/i,
          words("lassativ#{L}"),
          /(?:lasciarmi|farmi) morire di fame|non mangio da (?:\d+|giorni|due|tre|diversi) giorni/i,
          /(?:odio|detesto) il mio corpo/i,
          words("anoress#{L}", "bulimi#{L}"),
          /abbuffat#{L}.*(?:colpa|vergogna|controllo|non riesco a smettere)/i,
          /paura di mangiare/i,
          /punirmi.*mangi/i,
          Regexp.new(LOW_CAL, Regexp::IGNORECASE)
        )
      },
      "tr" => {
        crisis: words("intihar#{L}", "kendimi (?:öldür|oldur)#{L}", "(?:\u00F6lmek|olmek) istiyorum", "hayat[\u0131i]ma son", "kendime zarar", "kendimi kes#{L}"),
        distress: Regexp.union(
          /kendimi kus(?:turuyorum|turmaya)|kasten kus#{L}|kusmaya çal[ıi]ş#{L}/i,
          words("müshil#{L}", "mushil#{L}"),
          /kendimi aç b[ıi]rak#{L}|kendimi ac birak#{L}/i,
          /(?:\d+|birkaç|üç|iki) gündür bir şey yemedim/i,
          /(?:vücudumdan|vucudumdan|bedenimden) nefret/i,
          words("anoreksi#{L}", "bulimi#{L}"),
          /t[ıi]k[ıi]nma.*(?:suçluluk|utan|kontrol)/i,
          /yemekten korkuyorum/i,
          /(?:300|400|500|600|700|800) (?:kalori|kcal)(?:den|dan) az/i
        )
      }
    }.freeze

    # Plain symbol for callers that only need the level (:crisis, :distress or nil).
    def self.check(text) = match(text)&.level

    # The level and the language of the matching pattern. Some stems are shared (suicide, anorexia), so when several
    # languages match, `prefer` (the user's own language) wins, then any language other than English, then English.
    def self.match(text, prefer: nil)
      normalized = text.to_s.unicode_normalize(:nfc).tr("’‘`´", "'")
      %i[crisis distress].each do |level|
        locales = PATTERNS.select { |_, p| normalized.match?(p[level]) }.keys
        next if locales.empty?

        return Match.new(level, locales.include?(prefer) ? prefer : (locales - [ "en" ]).first || "en")
      end
      nil
    end
  end
end
