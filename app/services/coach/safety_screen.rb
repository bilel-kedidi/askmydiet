module Coach
  # Cheap deterministic pre-check that runs before any LLM call. The model also has a
  # flag_wellbeing_concern tool for subtler cases; this catches the obvious ones with no dependency on it.
  module SafetyScreen
    CRISIS = /\b(kill(ing)? myself|suicid\w*|end(ing)? my life|want(ed)? to die|better off dead|self[- ]?harm\w*|hurt(ing)? myself|cut(ting)? myself)\b/i

    DISORDERED = Regexp.union(
      /\bpurg(e|ed|es|ing)\b/i,
      /\b(make|made|making|force|forced) myself (throw up|vomit|puke|sick)\b/i,
      /\bthrow(ing)? up (my|after|on purpose)/i,
      /\blaxatives?\b.*\b(lose|weight|burn|after)\b/i,
      /\bstarv(e|ed|ing) myself\b/i,
      /\b(haven'?t|have not|didn'?t) eaten? (anything )?(in|for) (\d+|a few|several|two|three) days?\b/i,
      /\bpunish(ing)? myself\b.*\b(eat|food|ate)\b/i,
      /\b(hate|disgusted (by|with)) my (body|self)\b/i,
      /\b(anorexi\w*|bulimi\w*|pro[- ]?ana|pro[- ]?mia)\b/i,
      /\b(binge\w*)\b.*\b(guilt\w*|out of control|can'?t stop|hate myself|ashamed)\b/i,
      /\b(under|below|less than) ?(300|400|500|600|700|800) ?(cal|kcal|calories)\b/i,
      /\b(afraid|scared|terrified) (of|to) eat/i
    )

    def self.check(text)
      return :crisis if text.match?(CRISIS)
      return :distress if text.match?(DISORDERED)

      nil
    end
  end
end
