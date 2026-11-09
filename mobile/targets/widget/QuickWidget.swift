import SwiftUI
import WidgetKit

// Same App Group the app writes to (see src/lib/widgets.ts). The app stores one JSON string under "snapshot".
private let appGroup = "group.com.askmydiet.app"

struct Snapshot: Decodable {
    struct Kcal: Decodable { let consumed: Int; let target: Int? }
    struct Water: Decodable { let ml: Int; let target: Int?; let text: String }
    struct Fast: Decodable { let label: String; let startedAt: Double; let goalAt: Double; let endsAt: String }
    struct Preset: Decodable { let label: String; let ml: Int }
    struct Labels: Decodable { let fasting: String; let idle: String; let goalReached: String; let calories: String; let water: String; let logMeal: String; let start: String; let kcal: String }

    let signedIn: Bool
    let kcal: Kcal
    let water: Water
    let fast: Fast?
    let presets: [Preset]
    let labels: Labels

    static func load() -> Snapshot? {
        guard let json = UserDefaults(suiteName: appGroup)?.string(forKey: "snapshot"), let data = json.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode(Snapshot.self, from: data)
    }
}

struct Entry: TimelineEntry {
    let date: Date
    let snapshot: Snapshot?
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: Date(), snapshot: nil) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(Entry(date: Date(), snapshot: Snapshot.load())) }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let snap = Snapshot.load()
        let now = Date()
        var entries = [Entry(date: now, snapshot: snap)]
        // One more entry when the fast reaches its goal, so the countdown flips to "Goal reached" on its own.
        if let goal = snap?.fast.map({ Date(timeIntervalSince1970: $0.goalAt / 1000) }), goal > now {
            entries.append(Entry(date: goal, snapshot: snap))
        }
        completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(30 * 60))))
    }
}

private let ink = Color(red: 0.043, green: 0.122, blue: 0.09)
private let accent = Color(red: 0.4, green: 0.78, blue: 0.608)

struct QuickWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: Entry

    var body: some View {
        if let s = entry.snapshot, s.signedIn {
            content(s)
        } else {
            VStack(alignment: .leading) {
                Text("AskMyDiet").font(.headline).foregroundStyle(.white)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }

    @ViewBuilder
    func content(_ s: Snapshot) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            fasting(s)
            Text("\(s.kcal.consumed)\(s.kcal.target.map { " / \($0)" } ?? "") \(s.labels.kcal)  ·  \(s.water.text)")
                .font(.caption)
                .foregroundStyle(.white.opacity(0.85))
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            if family != .systemSmall {
                Spacer(minLength: 0)
                HStack(spacing: 8) {
                    ForEach(s.presets, id: \.ml) { p in
                        pill("+ \(p.label.replacingOccurrences(of: "+ ", with: ""))", url: "askmydiet:///quick-water?ml=\(p.ml)", filled: false)
                    }
                    pill("+ \(s.labels.logMeal)", url: "askmydiet:///add-meal", filled: true)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .widgetURL(URL(string: "askmydiet:///fasting"))
    }

    @ViewBuilder
    func fasting(_ s: Snapshot) -> some View {
        if let f = s.fast {
            let start = Date(timeIntervalSince1970: f.startedAt / 1000)
            let goal = Date(timeIntervalSince1970: f.goalAt / 1000)
            Text("\(s.labels.fasting) · \(f.label)").font(.caption).foregroundStyle(.white.opacity(0.6))
            if entry.date >= goal {
                Text(s.labels.goalReached).font(.title3.bold()).foregroundStyle(.white)
            } else {
                // A live countdown drawn by the system: it keeps ticking without the app running.
                Text(timerInterval: start...goal, countsDown: true)
                    .font(.system(size: family == .systemSmall ? 28 : 34, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(.white)
                Text(f.endsAt).font(.caption2).foregroundStyle(accent)
            }
        } else {
            Text(s.labels.fasting).font(.caption).foregroundStyle(.white.opacity(0.6))
            Text(s.labels.idle).font(.headline).foregroundStyle(.white)
        }
    }

    func pill(_ title: String, url: String, filled: Bool) -> some View {
        Link(destination: URL(string: url)!) {
            Text(title)
                .font(.footnote.weight(.bold))
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .foregroundStyle(filled ? ink : .white)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 8)
                .background(filled ? accent : Color.white.opacity(0.14), in: Capsule())
        }
    }
}

struct QuickWidget: Widget {
    let kind = "QuickWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: Provider()) { entry in
            QuickWidgetView(entry: entry).containerBackground(for: .widget) { ink }
        }
        .configurationDisplayName("AskMyDiet")
        .description("Fasting countdown, calories, and one-tap water and meal logging.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
