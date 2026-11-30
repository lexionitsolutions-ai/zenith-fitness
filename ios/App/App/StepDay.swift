import Foundation

struct StepDayRange {
    let businessDate: String
    let start: Date
    let end: Date
}

// Match the server's India business day, regardless of travel or phone timezone.
enum StepDay {
    static var calendar: Calendar {
        var value = Calendar(identifier: .gregorian)
        value.timeZone = TimeZone(identifier: "Asia/Kolkata")!
        return value
    }

    static func key(_ date: Date) -> String {
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year!, parts.month!, parts.day!)
    }

    static func ranges(now: Date, enabledAt: Date) -> [StepDayRange] {
        let today = calendar.startOfDay(for: now)
        return (0..<7).reversed().compactMap { offset in
            let day = calendar.date(byAdding: .day, value: -offset, to: today)!
            let start = max(day, enabledAt)
            let end = min(calendar.date(byAdding: .day, value: 1, to: day)!, now)
            guard start < end else { return nil }
            return StepDayRange(businessDate: key(day), start: start, end: end)
        }
    }

    static func merge(_ steps: Int, into days: [String: Int], day: String, now: Date) -> [String: Int] {
        let oldest = key(calendar.date(byAdding: .day, value: -6, to: calendar.startOfDay(for: now))!)
        let today = key(now)
        var result = days.filter { $0.key >= oldest && $0.key <= today }
        guard day >= oldest && day <= today else { return result }
        result[day] = min(150000, max(result[day] ?? 0, max(0, steps)))
        return result
    }
}
