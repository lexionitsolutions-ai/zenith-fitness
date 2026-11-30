import Foundation

func date(_ value: String) -> Date { ISO8601DateFormatter().date(from: value)! }
func expect(_ condition: @autoclosure () -> Bool, _ message: String) {
    if !condition() { fatalError(message) }
}

expect(StepDay.key(date("2026-11-29T18:29:59Z")) == "2026-11-29", "Before midnight IST")
expect(StepDay.key(date("2026-11-29T18:30:00Z")) == "2026-11-30", "Midnight IST rollover")
let now = date("2026-11-30T12:00:00Z")
let ranges = StepDay.ranges(now: now, enabledAt: date("2026-11-01T00:00:00Z"))
expect(ranges.count == 7, "Only seven business dates should be queried")
expect(ranges.first!.businessDate == "2026-11-24", "Oldest date matches server retention")
expect(ranges.first!.start == date("2026-11-23T18:30:00Z"), "India day query starts at midnight IST")
expect(ranges.last!.end == now, "Today's query must not include future motion")
for index in 1..<ranges.count {
    expect(ranges[index - 1].end == ranges[index].start, "Ranges must not overlap or omit midnight steps")
}
let enabled = now.addingTimeInterval(-60)
let recent = StepDay.ranges(now: now, enabledAt: enabled)
expect(recent.count == 1 && recent[0].start == enabled, "Never import a previous member's pre-activation steps")
expect(StepDay.ranges(now: now, enabledAt: now.addingTimeInterval(60)).isEmpty, "Future activation must not query an inverted range")
var days = ["2026-11-23": 20000, "2026-11-29": 8000, "2026-12-01": 10000]
days = StepDay.merge(7000, into: days, day: "2026-11-29", now: now)
expect(days["2026-11-29"] == 8000, "Repeated lower readings must not reduce progress")
expect(days["2026-11-23"] == nil && days["2026-12-01"] == nil, "Remove old and future local readings")
days = StepDay.merge(10000, into: days, day: "2026-11-29", now: now)
expect(days["2026-11-29"] == 10000, "Historical and live readings use max, not addition")
days = StepDay.merge(-1, into: days, day: "2026-11-30", now: now)
expect(days["2026-11-30"] == 0, "Clamp invalid negative readings")
days = StepDay.merge(200000, into: days, day: "2026-11-30", now: now)
expect(days["2026-11-30"] == 150000, "Keep native readings within API bounds")
print("PASS: India midnight, seven-day recovery, activation bounds and duplicate-safe totals")
