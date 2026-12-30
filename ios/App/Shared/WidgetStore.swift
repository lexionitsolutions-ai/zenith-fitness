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
    static func clear() { SecItemDelete(query("snapshot") as CFDictionary) }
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
