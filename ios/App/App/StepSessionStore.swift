import Foundation
import Security

struct StepSession: Codable {
    let memberId: String
    let origin: String
    let cookie: String
}

// Only the native background uploader can retrieve this copy of the existing
// HttpOnly login cookie. It is never exposed to JavaScript or UserDefaults.
enum StepSessionStore {
    private static var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: "com.zenithfitness.app.steps",
         kSecAttrAccount as String: "session"]
    }

    static func save(_ session: StepSession) throws {
        let data = try JSONEncoder().encode(session)
        let attributes: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]
        var status = SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(query.merging(attributes) { _, new in new } as CFDictionary, nil)
        }
        guard status == errSecSuccess else {
            throw NSError(domain: "ZenithSteps.Keychain", code: Int(status))
        }
    }

    static func read() -> StepSession? {
        var lookup = query
        lookup[kSecReturnData as String] = true
        lookup[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        guard SecItemCopyMatching(lookup as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        return try? JSONDecoder().decode(StepSession.self, from: data)
    }

    static func clear() { SecItemDelete(query as CFDictionary) }
}
