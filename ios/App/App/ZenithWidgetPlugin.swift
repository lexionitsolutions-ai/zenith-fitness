import Foundation
import Capacitor
import WidgetKit

@objc(ZenithWidgetPlugin)
public class ZenithWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ZenithWidgetPlugin"
    public let jsName = "ZenithWidget"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise), CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise)]
    @objc func update(_ call: CAPPluginCall) {
        guard let memberId = call.getString("memberId"), UUID(uuidString: memberId) != nil,
              let streak = call.getInt("streak"), let steps = call.getInt("steps"),
              let day = call.getString("businessDate"), let updated = call.getString("updatedAt") else { call.reject("Invalid widget snapshot"); return }
        let snapshot = ZenithWidgetSnapshot(memberId: memberId, streak: max(0, streak), steps: max(0, steps), businessDate: day, updatedAt: updated, streakExpiresAt: call.getString("streakExpiresAt"))
        do {
            try ZenithWidgetStore.write("snapshot", JSONEncoder().encode(snapshot))
            if #available(iOS 14.0, *) { WidgetCenter.shared.reloadTimelines(ofKind: "ZenithFitnessWidget") }
            call.resolve()
        } catch { call.reject("Unable to update the widget") }
    }
    @objc func clear(_ call: CAPPluginCall) {
        ZenithWidgetStore.clear()
        if #available(iOS 14.0, *) { WidgetCenter.shared.reloadTimelines(ofKind: "ZenithFitnessWidget") }
        call.resolve()
    }
}
