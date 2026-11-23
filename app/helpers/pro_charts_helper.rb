# Small inline-SVG charts for the nutritionist area. Only numbers and ISO dates go into the markup.
module ProChartsHelper
  W = 640
  H = 180
  PAD = { l: 44, r: 10, t: 12, b: 22 }.freeze

  # points: [[Date, Numeric], ...] oldest first.
  def line_chart(points, unit:, from:, to:)
    return content_tag(:p, "No measurements in this period.", class: "muted") if points.empty?

    span = [ (to - from).to_i, 1 ].max
    values = points.map(&:last).map(&:to_f)
    lo = values.min.floor - 1
    hi = values.max.ceil + 1
    x = ->(d) { PAD[:l] + ((d - from).to_f / span) * (W - PAD[:l] - PAD[:r]) }
    y = ->(v) { PAD[:t] + (1 - (v - lo) / (hi - lo).to_f) * (H - PAD[:t] - PAD[:b]) }
    line = points.map { |d, v| "#{x.(d).round(1)},#{y.(v.to_f).round(1)}" }.join(" ")
    dots = points.map { |d, v| %(<circle cx="#{x.(d).round(1)}" cy="#{y.(v.to_f).round(1)}" r="3" fill="var(--accent)"><title>#{d}: #{v.to_f} #{unit}</title></circle>) }.join
    axis = [ lo, (lo + hi) / 2.0, hi ].map { |v| %(<text x="0" y="#{y.(v).round(1) + 4}">#{v.round(1)}</text>) }.join
    ends = %(<text x="#{PAD[:l]}" y="#{H - 4}">#{from}</text><text x="#{W - PAD[:r]}" y="#{H - 4}" text-anchor="end">#{to}</text>)
    %(<svg class="chart" viewBox="0 0 #{W} #{H}" role="img">#{axis}#{ends}<polyline points="#{line}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>#{dots}</svg>).html_safe
  end

  # days: EnergyBalance rows. Per day, a bar for what was eaten (green on a loss day, red on a gain day) beside a grey
  # bar for what was burned.
  def balance_chart(days)
    return content_tag(:p, "No data.", class: "muted") if days.empty?

    top = [ days.flat_map { |d| [ d[:eaten], d[:burned].to_i ] }.max, 1 ].max.ceil(-2)
    slot = (W - PAD[:l] - PAD[:r]).to_f / days.size
    bar = [ slot * 0.4, 14 ].min
    y = ->(v) { PAD[:t] + (1 - v / top.to_f) * (H - PAD[:t] - PAD[:b]) }
    colour = { "loss" => "var(--accent)", "gain" => "var(--danger)", "even" => "var(--muted)" }
    bars = days.each_with_index.map do |d, i|
      x0 = PAD[:l] + i * slot + (slot - 2 * bar) / 2
      eaten = d[:eaten].positive? ? %(<rect x="#{x0.round(1)}" y="#{y.(d[:eaten]).round(1)}" width="#{bar.round(1)}" height="#{(H - PAD[:b] - y.(d[:eaten])).round(1)}" fill="#{colour.fetch(d[:kind], "var(--muted)")}" opacity="#{d[:kind] ? 1 : 0.4}"><title>#{d[:date]}: ate #{d[:eaten]} kcal</title></rect>) : ""
      burned = d[:burned] ? %(<rect x="#{(x0 + bar).round(1)}" y="#{y.(d[:burned]).round(1)}" width="#{bar.round(1)}" height="#{(H - PAD[:b] - y.(d[:burned])).round(1)}" fill="var(--line)"><title>#{d[:date]}: burned ~#{d[:burned]} kcal</title></rect>) : ""
      eaten + burned
    end.join
    axis = [ 0, top / 2, top ].map { |v| %(<text x="0" y="#{y.(v).round(1) + 4}">#{v}</text>) }.join
    ends = %(<text x="#{PAD[:l]}" y="#{H - 4}">#{days.first[:date]}</text><text x="#{W - PAD[:r]}" y="#{H - 4}" text-anchor="end">#{days.last[:date]}</text>)
    %(<svg class="chart" viewBox="0 0 #{W} #{H}" role="img">#{axis}#{ends}#{bars}</svg>).html_safe
  end

  # One bar per day for the minutes of exercise logged (hover for the sessions and calories burned).
  def workout_chart(range, workouts)
    return content_tag(:p, "No workouts in this period.", class: "muted") if workouts.empty?

    days = range.to_a
    by_day = workouts.group_by(&:performed_on)
    minutes = days.map { |d| (by_day[d] || []).sum { |w| w.duration_min.to_i } }
    top = [ minutes.max, 1 ].max.ceil(-1)
    slot = (W - PAD[:l] - PAD[:r]).to_f / days.size
    bar = [ slot * 0.6, 18 ].min
    y = ->(v) { PAD[:t] + (1 - v / top.to_f) * (H - PAD[:t] - PAD[:b]) }
    bars = days.each_with_index.filter_map do |d, i|
      next if minutes[i].zero?

      sessions = by_day[d].map { |w| "#{w.workout_type} #{w.duration_min ? "#{w.duration_min} min" : ""}#{w.calories_burned ? ", #{w.calories_burned} kcal" : ""}".strip }.join("; ")
      x0 = PAD[:l] + i * slot + (slot - bar) / 2
      %(<rect x="#{x0.round(1)}" y="#{y.(minutes[i]).round(1)}" width="#{bar.round(1)}" height="#{(H - PAD[:b] - y.(minutes[i])).round(1)}" fill="var(--accent)"><title>#{ERB::Util.h(d.to_s)}: #{ERB::Util.h(sessions)}</title></rect>)
    end.join
    axis = [ 0, top / 2, top ].map { |v| %(<text x="0" y="#{y.(v).round(1) + 4}">#{v} min</text>) }.join
    ends = %(<text x="#{PAD[:l]}" y="#{H - 4}">#{days.first}</text><text x="#{W - PAD[:r]}" y="#{H - 4}" text-anchor="end">#{days.last}</text>)
    %(<svg class="chart" viewBox="0 0 #{W} #{H}" role="img">#{axis}#{ends}#{bars}</svg>).html_safe
  end

  def signed_kcal(n) = n.nil? ? "–" : format("%+d", n)
end
