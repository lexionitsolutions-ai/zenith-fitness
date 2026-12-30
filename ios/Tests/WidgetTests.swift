import Foundation
@main struct WidgetTests {
 static func main() {
  let defaults = UserDefaults(suiteName: UUID().uuidString)!
  for mode in ["voice", "meal"] {
    precondition(MealShortcut.enqueue(URL(string:"zenithfitness://" + mode)!, defaults: defaults))
    precondition(MealShortcut.consume(defaults: defaults) == mode)
    precondition(MealShortcut.consume(defaults: defaults).isEmpty)
  }
  precondition(!MealShortcut.enqueue(URL(string:"zenithfitness://dashboard")!, defaults: defaults))
  let snapshot = ZenithWidgetSnapshot(memberId:"test",streak:12,steps:8240,businessDate:"2026-12-04",updatedAt:"",streakExpiresAt:"2026-12-05T12:00:00.000Z")
  func date(_ s:String)->Date { ISO8601DateFormatter().date(from:s)! }
  precondition(snapshot.value(stepsMode:true,at:date("2026-12-04T18:29:59Z"))==8240)
  precondition(snapshot.value(stepsMode:true,at:date("2026-12-04T18:30:00Z"))==0)
  precondition(snapshot.value(stepsMode:false,at:date("2026-12-05T11:59:59Z"))==12)
  precondition(snapshot.value(stepsMode:false,at:date("2026-12-05T12:00:01Z"))==0)
  let negative=ZenithWidgetSnapshot(memberId:"test",streak:-1,steps:-9,businessDate:"2026-12-04",updatedAt:"",streakExpiresAt:nil)
  precondition(negative.value(stepsMode:true,at:date("2026-12-04T12:00:00Z"))==0)
  print("PASS: widget midnight rollover in India, streak expiry, and negative-value guards")
 }
}
