import SwiftUI
import WidgetKit
import ActivityKit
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
    var mealStatus: MealStatus? = nil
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
        let voice = MealStatus.current
        var dates = [now]
        if let voice { dates.append(voice.expires) }
        var calendar = Calendar(identifier: .gregorian); calendar.timeZone = TimeZone(identifier: "Asia/Kolkata")!
        if let midnight = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: now)) { dates.append(midnight) }
        if let text = snapshot?.streakExpiresAt {
            let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            if let expiry = f.date(from: text), expiry >= now { dates.append(expiry.addingTimeInterval(1)) }
        }
        completion(Timeline(entries: dates.sorted().map { ZenithEntry(date: $0, snapshot: snapshot, steps: steps, mealStatus: $0 < (voice?.expires ?? now) ? voice : nil) }, policy: .after(now.addingTimeInterval(1800))))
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
        let large = family == .systemLarge
        let small = family == .systemSmall
        let state = entry.mealStatus?.status
        let values = count == nil ? nil : data?.macroGrams
        VStack(alignment: .leading, spacing: large ? 9 : 4) {
            if !small {
                Text("ZENITH  /  CALORIES").font(.caption2.bold()).foregroundStyle(gold)
            }
            HStack(alignment: .firstTextBaseline, spacing: 5) {
                Text(count.map(String.init) ?? "--")
                    .font(.system(size: large ? 38 : (small ? 21 : 25), weight: .bold, design: .rounded))
                Text(goal > 0 ? "/ " + String(goal) + " kcal" : "kcal").font(.caption.bold())
                if !small, let kcal = count, goal > 0 {
                    Spacer(minLength: 2)
                    Text(String(abs(goal-kcal)) + (goal >= kcal ? " left" : " over"))
                        .font(.caption.bold()).foregroundStyle(gold)
                }
            }.lineLimit(1).minimumScaleFactor(0.65)
            if goal > 0 {
                ProgressView(value: Double(min(count ?? 0,goal)), total: Double(goal)).tint(gold)
            }
            if let values, values.count == 4 {
                VStack(spacing: large ? 8 : 3) {
                    HStack(spacing: 5) {
                        nutrient("P", "Protein", values[0])
                        nutrient("C", "Carbs", values[1])
                    }
                    HStack(spacing: 5) {
                        nutrient("F", "Fat", values[2])
                        nutrient("Fi", "Fibre", values[3])
                    }
                }
                if large && (data?.macrosPartial == true || data?.caloriesPending == true) {
                    Text("Partial estimates").font(.caption2).foregroundStyle(gold)
                }
            } else {
                Text("Open Zenith to refresh").font(.caption).minimumScaleFactor(0.7)
            }
            if #available(iOSApplicationExtension 17.0, *) {
                HStack(spacing: 6) {
                    if let state {
                        Label(state, systemImage: state == "Listening" ? "waveform" : (state == "Meal saved" ? "checkmark.circle.fill" : "clock"))
                            .foregroundStyle(state == "Listening" ? Color.pink : Color.mint)
                            .frame(maxWidth: .infinity, minHeight: 26)
                    } else {
                        Link(destination: URL(string:"zenithfitness://meal")!) {
                            Text("+ Meal").frame(maxWidth: .infinity, minHeight: large ? 40 : 26)
                                .background(gold.opacity(0.13), in: Capsule()).contentShape(Rectangle())
                        }
                    }
                    if #available(iOSApplicationExtension 18.0, *), data?.voiceReady == true {
                        if state != "Saving" {
                            Button(intent: RecordZenithMeal(stop: state == "Listening")) {
                                Label(state == "Listening" ? "Stop" : "Voice", systemImage: state == "Listening" ? "stop.fill" : "mic.fill")
                                    .foregroundStyle(state == "Listening" ? Color.white : gold)
                                    .frame(maxWidth: .infinity, minHeight: large ? 40 : 26)
                                    .background(state == "Listening" ? Color.red : gold.opacity(0.13), in: Capsule())
                            }.buttonStyle(.plain)
                        }
                    } else {
                        Link(destination: URL(string:"zenithfitness://voice")!) {
                            Label("Voice", systemImage: "mic.fill")
                                .frame(maxWidth: .infinity, minHeight: large ? 40 : 26)
                                .background(gold.opacity(0.13), in: Capsule()).contentShape(Rectangle())
                        }
                    }
                }.font(.caption.bold()).foregroundStyle(gold).lineLimit(1).minimumScaleFactor(0.7)
            }
        }.foregroundStyle(.white).privacySensitive()
        .containerBackground(Color(red: 0.03, green: 0.12, blue: 0.09), for: .widget)
        .widgetURL(URL(string: "zenithfitness://meal"))
    }
    private func nutrient(_ short: String, _ name: String, _ amount: String) -> some View {
        let compact = family == .systemSmall
        let large = family == .systemLarge
        return HStack(spacing: compact ? 2 : 4) {
            Text(compact ? short : name).foregroundStyle(gold)
            Text(amount + "g").monospacedDigit()
        }
        .font(.system(size: large ? 15 : (compact ? 10 : 12), weight: .semibold))
        .lineLimit(1).minimumScaleFactor(0.65)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, large ? 8 : 0)
        .accessibilityLabel(name + " " + amount + " grams")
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
@available(iOSApplicationExtension 18.0, *)
struct ZenithMealActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: MealAttributes.self) { context in
            HStack {
                Image(systemName:"waveform").foregroundStyle(.mint)
                Text(context.state.status).bold()
                Spacer()
                if context.state.status == "Listening" {
                    Text(context.attributes.started, style: .timer).monospacedDigit().frame(width: 54)
                    Button(intent: RecordZenithMeal(stop:true)) { Label("Stop",systemImage:"stop.fill") }
                        .buttonStyle(.borderedProminent).tint(.red)
                }
            }.padding().activityBackgroundTint(Color(red:0.03,green:0.12,blue:0.09)).foregroundStyle(.white)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { Text("Zenith").foregroundStyle(.yellow) }
                DynamicIslandExpandedRegion(.trailing) {
                    if context.state.status == "Listening" {
                        Button(intent: RecordZenithMeal(stop:true)) { Label("Stop",systemImage:"stop.fill") }.tint(.red)
                    }
                }
                DynamicIslandExpandedRegion(.bottom) { Text(context.state.status) }
            } compactLeading: {
                Image(systemName:"waveform").foregroundStyle(.mint)
            } compactTrailing: {
                if context.state.status == "Listening" {
                    Text(context.attributes.started, style:.timer).monospacedDigit().frame(width:44)
                } else { Image(systemName:context.state.status == "Meal saved" ? "checkmark" : "ellipsis") }
            } minimal: { Image(systemName:"mic.fill") }
        }
    }
}

@main
struct ZenithWidgets: WidgetBundle {
    var body: some Widget {
        ZenithFitnessWidget()
        ZenithCalorieWidget()
        if #available(iOSApplicationExtension 18.0, *) { ZenithMealActivity() }
    }
}
