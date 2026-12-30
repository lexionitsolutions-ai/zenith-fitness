import Foundation
import Security

struct ZenithWidgetSnapshot: Codable {
    var memberId: String
    var streak: Int
    var steps: Int
    var businessDate: String
    var updatedAt: String
    var streakExpiresAt: String?
    var calories: Int? = nil
    var calorieTarget: Int? = nil
    var calorieDate: String? = nil
    var caloriesPending: Bool? = nil
    var voiceReady: Bool? = nil
    var macroGrams: [String]? = nil
    var macrosPartial: Bool? = nil
    func value(stepsMode: Bool, at date: Date) -> Int {
        if stepsMode {
            let format = DateFormatter(); format.dateFormat = "yyyy-MM-dd"; format.timeZone = TimeZone(identifier: "Asia/Kolkata"); format.locale = Locale(identifier: "en_US_POSIX")
            return format.string(from: date) == businessDate ? max(0, steps) : 0
        }
        if let text = streakExpiresAt {
            let format = ISO8601DateFormatter(); format.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            let expiry = format.date(from: text) ?? ISO8601DateFormatter().date(from: text)
            if let expiry, date > expiry { return 0 }
        }
        return max(0, streak)
    }
}

enum ZenithWidgetStore {
    static let group = "VDAKF8564T.com.zenithfitness.app.widgetdata"
    static func query(_ name: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "com.zenithfitness.widget", kSecAttrAccount as String: name, kSecAttrAccessGroup as String: group]
    }
    static func read(_ name: String) -> Data? {
        var query = query(name); query[kSecReturnData as String] = true; query[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?; guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess else { return nil }
        return result as? Data
    }
    static func write(_ name: String, _ data: Data) throws {
        let query = query(name)
        let status = SecItemUpdate(query as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if status == errSecItemNotFound {
            var item = query; item[kSecValueData as String] = data; item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            let added = SecItemAdd(item as CFDictionary, nil)
            guard added == errSecSuccess else { throw NSError(domain: NSOSStatusErrorDomain, code: Int(added)) }
        } else if status != errSecSuccess { throw NSError(domain: NSOSStatusErrorDomain, code: Int(status)) }
    }
    static var snapshot: ZenithWidgetSnapshot? { read("snapshot").flatMap { try? JSONDecoder().decode(ZenithWidgetSnapshot.self, from: $0) } }
    static var stepsMode: Bool { read("mode").flatMap { String(data: $0, encoding: .utf8) } == "steps" }
    static func clear() { SecItemDelete(query("snapshot") as CFDictionary); SecItemDelete(query("mealStatus") as CFDictionary) }
}

enum MealShortcut {
    private static let key = "zenithMealLaunch"
    static func enqueue(_ url: URL, defaults: UserDefaults = .standard) -> Bool {
        guard url.scheme == "zenithfitness", let mode = url.host,
              ["meal", "voice"].contains(mode) else { return false }
        defaults.set(["mode": mode, "time": Date().timeIntervalSince1970], forKey: key)
        return true
    }

    static func consume(defaults: UserDefaults = .standard) -> String {
        guard let entry = defaults.dictionary(forKey: key) else { return "" }
        defaults.removeObject(forKey: key)
        guard let time = entry["time"] as? Double,
              (0.0...45.0).contains(Date().timeIntervalSince1970 - time) else { return "" }
        return entry["mode"] as? String ?? ""
    }
}

#if os(iOS)
import ActivityKit
import AppIntents

@available(iOS 16.2, *)
struct MealAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var status: String
    }
    let started: Date
}

struct MealStatus: Codable {
    let member: String
    let status: String
    let date: Date
    var expires: Date { date.addingTimeInterval(status == "Listening" ? 32 : (status == "Saving" ? 45 : 20)) }
    static var current: MealStatus? {
        guard let data = ZenithWidgetStore.read("mealStatus"),
              let value = try? JSONDecoder().decode(Self.self, from: data),
              value.member == ZenithWidgetStore.snapshot?.memberId, value.expires > Date() else { return nil }
        return value
    }
}

@available(iOS 18.0, *)
struct RecordZenithMeal: AudioRecordingIntent, LiveActivityIntent {
    static var title: LocalizedStringResource = "Record a Zenith meal"
    static var openAppWhenRun: Bool = false
    static var isDiscoverable: Bool = false
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    @Parameter(title: "Stop and save") var stop: Bool
    init() {}
    init(stop: Bool) { self.stop = stop }
    @MainActor func perform() async throws -> some IntentResult {
        #if canImport(Capacitor)
        if stop { await MealRecorder.shared.finish() }
        else { await MealRecorder.shared.start() }
        #endif
        return .result()
    }
}

#endif
