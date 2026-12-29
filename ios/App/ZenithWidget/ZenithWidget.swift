import SwiftUI
import WidgetKit
import AppIntents

enum ZenithMetric: String, AppEnum {
    case streak, steps
    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Widget display")
    static var caseDisplayRepresentations: [ZenithMetric: DisplayRepresentation] = [.streak: "Streak", .steps: "Steps"]
}
struct SetZenithMetric: AppIntent {
    static var title: LocalizedStringResource = "Switch Zenith widget display"
    static var openAppWhenRun: Bool = false
    @Parameter(title: "Display") var metric: ZenithMetric
    init() {}
    init(_ metric: ZenithMetric) { self.metric = metric }
    func perform() async throws -> some IntentResult {
        try ZenithWidgetStore.write("mode", Data(metric.rawValue.utf8))
        WidgetCenter.shared.reloadTimelines(ofKind: "ZenithFitnessWidget")
        return .result()
    }
}
struct ZenithEntry: TimelineEntry {
    let date: Date
    let snapshot: ZenithWidgetSnapshot?
    let steps: Bool
}
struct ZenithProvider: TimelineProvider {
    func placeholder(in context: Context) -> ZenithEntry {
        ZenithEntry(date: Date(), snapshot: ZenithWidgetSnapshot(memberId: "preview", streak: 12, steps: 8240, businessDate: "2026-12-04", updatedAt: "", streakExpiresAt: nil), steps: false)
    }
    func getSnapshot(in context: Context, completion: @escaping (ZenithEntry) -> Void) {
        completion(ZenithEntry(date: Date(), snapshot: ZenithWidgetStore.snapshot, steps: ZenithWidgetStore.stepsMode))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<ZenithEntry>) -> Void) {
        let now = Date(), snapshot = ZenithWidgetStore.snapshot, steps = ZenithWidgetStore.stepsMode
        var dates = [now]
        var calendar = Calendar(identifier: .gregorian); calendar.timeZone = TimeZone(identifier: "Asia/Kolkata")!
        if let midnight = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: now)) { dates.append(midnight) }
        if let text = snapshot?.streakExpiresAt {
            let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            if let expiry = f.date(from: text), expiry >= now { dates.append(expiry.addingTimeInterval(1)) }
        }
        completion(Timeline(entries: dates.sorted().map { ZenithEntry(date: $0, snapshot: snapshot, steps: steps) }, policy: .after(now.addingTimeInterval(1800))))
    }
}
struct ZenithWidgetView: View {
    let entry: ZenithEntry
    @Environment(\.widgetFamily) private var family
    private let gold = Color(red: 0.93, green: 0.81, blue: 0.43)
    private let green = Color(red: 0.028, green: 0.106, blue: 0.079)
    var body: some View {
        Group {
            if family == .accessoryInline {
                Text("Zenith: \(entry.snapshot?.value(stepsMode: false, at: entry.date) ?? 0) day streak | \(entry.snapshot?.value(stepsMode: true, at: entry.date) ?? 0) steps")
            } else if family == .accessoryCircular {
                VStack(spacing: 1) {
                    Image(systemName: entry.steps ? "figure.walk" : "flame.fill")
                    Text(number(entry.steps)).font(.system(size: 18, weight: .bold)).minimumScaleFactor(0.5)
                    Text(entry.steps ? "STEPS" : "STREAK").font(.system(size: 7, weight: .bold))
                }.widgetAccentable()
            } else if family == .accessoryRectangular {
                VStack(alignment: .leading) {
                    Text("ZENITH FITNESS").font(.system(size: 10, weight: .black))
                    Text("\(number(false)) day streak | \(number(true)) steps").font(.system(size: 13, weight: .bold)).minimumScaleFactor(0.5)
                }.widgetAccentable()
            } else {
                VStack(alignment: .leading, spacing: family == .systemSmall ? 4 : 12) {
                    HStack(spacing: 9) {
                        Image("ZenithLogo").resizable().scaledToFit().frame(width: family == .systemSmall ? 27 : 35, height: family == .systemSmall ? 25 : 33)
                        VStack(alignment: .leading, spacing: 0) {
                            Text("ZENITH").font(.system(size: 12, weight: .black)).foregroundStyle(gold)
                            Text("FITNESS").font(.system(size: 8, weight: .medium)).foregroundStyle(.white.opacity(0.7))
                        }
                        Spacer(minLength: 0)
                    }
                    if family == .systemSmall {
                        HStack(spacing: 0) { metricButton(.streak, selected: !entry.steps); metricButton(.steps, selected: entry.steps) }
                            .background(Color.white.opacity(0.07), in: Capsule())
                        metric(entry.steps)
                    } else {
                        Spacer(minLength: 0)
                        HStack(alignment: .center, spacing: 16) {
                            metric(false).frame(maxWidth: .infinity, alignment: .leading)
                            Rectangle().fill(gold.opacity(0.25)).frame(width: 1)
                            metric(true).frame(maxWidth: .infinity, alignment: .leading)
                        }.frame(maxHeight: family == .systemMedium ? 65 : 140)
                        if family == .systemLarge || family == .systemExtraLarge {
                            Text("Every visit. Every step. Keep showing up.").font(.system(size: 15, weight: .medium)).foregroundStyle(.white.opacity(0.75)).padding(.top, 12)
                        }
                        Spacer(minLength: 0)
                    }
                    Text(entry.snapshot == nil ? "Log in to Zenith to get started" : "Open Zenith to refresh")
                        .font(.system(size: 8)).foregroundStyle(.white.opacity(0.65)).lineLimit(1).minimumScaleFactor(0.6)
                }
            }
        }
        .containerBackground(green, for: .widget)
        .widgetURL(URL(string: "zenithfitness://dashboard"))
        .privacySensitive()
    }
    private func number(_ steps: Bool) -> String {
        entry.snapshot.map { $0.value(stepsMode: steps, at: entry.date).formatted() } ?? "--"
    }
    private func metric(_ steps: Bool) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(number(steps)).font(.system(size: family == .systemSmall ? 32 : 44, weight: .black, design: .rounded))
                .foregroundStyle(gold).minimumScaleFactor(0.4).lineLimit(1)
            Text(steps ? "STEPS TODAY" : "DAY GYM STREAK").font(.system(size: 9, weight: .bold)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7)
        }
    }
    private func metricButton(_ metric: ZenithMetric, selected: Bool) -> some View {
        Button(intent: SetZenithMetric(metric)) {
            Text(metric == .streak ? "Streak" : "Steps").font(.system(size: 10, weight: .bold))
                .foregroundStyle(selected ? green : Color.white.opacity(0.7))
                .frame(maxWidth: .infinity).padding(.vertical, family == .systemSmall ? 3 : 5)
                .background(selected ? gold : Color.clear, in: Capsule())
        }.buttonStyle(.plain)
    }
}
struct ZenithFitnessWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "ZenithFitnessWidget", provider: ZenithProvider()) { entry in ZenithWidgetView(entry: entry) }
            .configurationDisplayName("Zenith Streak & Steps")
            .description("Your gym streak and daily steps. Tap Streak or Steps to switch. Open Zenith to refresh.")
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .systemExtraLarge, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

struct CalorieView: View {
    @Environment(\.widgetFamily) private var family
    private let gold = Color(red: 0.94, green: 0.81, blue: 0.40)
    let entry: ZenithEntry
    var body: some View {
        let format = Date.ISO8601FormatStyle(timeZone: TimeZone(identifier: "Asia/Kolkata")!).year().month().day()
        let data = entry.snapshot
        let count = data?.calorieDate == entry.date.formatted(format) ? data?.calories : nil
        let goal = data?.calorieTarget ?? 0
        VStack(alignment: .leading, spacing: family == .systemLarge ? 14 : 6) {
            Text("ZENITH  /  CALORIES").font(.caption2.bold()).foregroundStyle(gold)
            if family == .systemLarge {
                ZStack {
                    Circle().stroke(Color.white.opacity(0.12), lineWidth: 12)
                    Circle().trim(from: 0, to: goal > 0 ? CGFloat(min(count ?? 0,goal)) / CGFloat(goal) : 0)
                        .stroke(gold, style: StrokeStyle(lineWidth: 12, lineCap: .round)).rotationEffect(.degrees(-90))
                    VStack {
                        Text(count.map { String($0) } ?? "--").font(.system(size: 38,weight: .bold,design: .rounded))
                        Text("kcal today").font(.caption)
                    }
                }.padding(8).frame(maxWidth: .infinity)
            } else {
            Text(count.map { String($0) + " kcal" } ?? "-- kcal")
                .font(.title.bold()).lineLimit(1).minimumScaleFactor(0.65)
            }
            if let kcal = count, goal > 0 {
                if family != .systemLarge { ProgressView(value: Double(min(kcal,goal)), total: Double(goal)).tint(gold) }
                Text(data?.caloriesPending == true ? "Estimates pending" : String(abs(goal-kcal)) + (goal >= kcal ? " left of " : " over ") + String(goal))
                    .font(.caption).minimumScaleFactor(0.7)
            } else {
                Text(count == nil ? "Open Zenith to refresh" : "Logged today").font(.caption)
            }
            if #available(iOSApplicationExtension 17.0, *) {
                HStack {
                    Link("+ Meal", destination: URL(string: "zenithfitness://meal")!)
                    Spacer()
                    Link("Voice", destination: URL(string: "zenithfitness://voice")!)
                }.font(.caption.bold()).foregroundStyle(gold)
            }
        }.foregroundStyle(.white).privacySensitive()
        .containerBackground(Color(red: 0.03, green: 0.12, blue: 0.09), for: .widget)
        .widgetURL(URL(string: "zenithfitness://meal"))
    }
}
struct ZenithCalorieWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "ZenithCalories", provider: ZenithProvider()) { entry in CalorieView(entry: entry) }
            .configurationDisplayName("Zenith Calories")
            .description("Track your daily intake and open meal logging.")
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}
@main
struct ZenithWidgets: WidgetBundle {
    var body: some Widget {
        ZenithFitnessWidget()
        ZenithCalorieWidget()
    }
}
