import Foundation
import Capacitor
import WidgetKit
import AVFoundation
import ActivityKit
import WebKit
import UIKit

@objc(ZenithWidgetPlugin)
public class ZenithWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ZenithWidgetPlugin"
    public let jsName = "ZenithWidget"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "consumeLaunch", returnType: CAPPluginReturnPromise), CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise), CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise)]
    @objc func consumeLaunch(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["mode": MealShortcut.consume()])
        }
    }
    @objc func update(_ call: CAPPluginCall) {
        guard let memberId = call.getString("memberId"), UUID(uuidString: memberId) != nil,
              let streak = call.getInt("streak"), let steps = call.getInt("steps"),
              let day = call.getString("businessDate"), let updated = call.getString("updatedAt") else { call.reject("Invalid widget snapshot"); return }
        let snapshot = ZenithWidgetSnapshot(memberId: memberId, streak: max(0, streak), steps: max(0, steps), businessDate: day, updatedAt: updated, streakExpiresAt: call.getString("streakExpiresAt"), calories: call.getInt("calories"), calorieTarget: call.getInt("calorieTarget"), calorieDate: call.getString("calorieDate"), caloriesPending: call.getBool("caloriesPending"), voiceReady: call.getBool("voiceEligible") == true && AVAudioSession.sharedInstance().recordPermission == .granted, macroGrams: call.getArray("macroGrams") as? [String], macrosPartial: call.getBool("macrosPartial"))
        do {
            try ZenithWidgetStore.write("snapshot", JSONEncoder().encode(snapshot))
            if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
            call.resolve()
        } catch { call.reject("Unable to update the widget") }
    }
    @objc func clear(_ call: CAPPluginCall) {
        ZenithWidgetStore.clear()
        if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
        call.resolve()
    }
}

@available(iOS 18.0, *)
@MainActor final class MealRecorder {
    static let shared = MealRecorder()
    private var recorder: AVAudioRecorder?
    private var activity: Activity<MealAttributes>?
    private var member = ""
    private var saving = false
    private var expiry: Task<Void, Never>?
    private let base = URL(string: "https://zenith-fitness-theta.vercel.app")!

    private func show(_ status: String) {
        let state = MealStatus(member: member, status: status, date: Date())
        try? ZenithWidgetStore.write("mealStatus", JSONEncoder().encode(state))
        WidgetCenter.shared.reloadTimelines(ofKind: "ZenithCalories")
    }

    func start() async {
        guard !saving, recorder == nil, let snapshot = ZenithWidgetStore.snapshot else { return }
        member = snapshot.memberId
        guard snapshot.voiceReady == true, AVAudioApplication.shared.recordPermission == .granted else {
            show("Open Zenith first"); return
        }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
            show("Enable Live Activities"); return
        }
        let session = AVAudioSession.sharedInstance()
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".m4a")
        do {
            let now = Date()
            activity = try Activity.request(attributes: MealAttributes(started: now),
                content: ActivityContent(state: .init(status: "Listening"), staleDate: now.addingTimeInterval(31)), pushType: nil)
            try session.setCategory(.record, mode: .default)
            try session.setActive(true)
            let mic = try AVAudioRecorder(url: url, settings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 24000,
                AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 64000])
            guard mic.record(forDuration: 30) else { throw URLError(.cannotCreateFile) }
            recorder = mic
            show("Listening")
            expiry = Task { [weak self] in
                for _ in 0..<60 {
                    do { try await Task.sleep(nanoseconds: 500_000_000) } catch { return }
                    guard let self, self.recorder === mic else { return }
                    if self.activity?.activityState != .active || !mic.isRecording || ZenithWidgetStore.snapshot?.memberId != self.member {
                        await self.discard(); return
                    }
                }
                await self?.discard()
            }
        } catch {
            try? FileManager.default.removeItem(at: url)
            await discard(message: "Open Zenith to retry")
        }
    }

    private func closeMic() {
        expiry?.cancel()
        expiry = nil
        recorder?.stop()
        recorder = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    private func discard(message: String = "Not saved") async {
        let url = recorder?.url
        closeMic()
        if let url { try? FileManager.default.removeItem(at: url) }
        await end(message)
    }

    private func end(_ message: String) async {
        let current = activity
        activity = nil
        show(message)
        await current?.end(ActivityContent(state: .init(status: message), staleDate: nil),
                           dismissalPolicy: .after(Date().addingTimeInterval(8)))
    }

    func finish() async {
        guard !saving, let mic = recorder else { return }
        saving = true
        defer { saving = false }
        let url = mic.url
        closeMic()
        defer { try? FileManager.default.removeItem(at: url) }
        show("Saving")
        await activity?.update(ActivityContent(state: .init(status: "Saving"), staleDate: Date().addingTimeInterval(40)))
        do {
            let cookies = await WKWebsiteDataStore.default().httpCookieStore.allCookies()
            guard let cookie = cookies.first(where: { $0.name == "zenith_session" && $0.domain == base.host && $0.isSecure }),
                  ZenithWidgetStore.snapshot?.memberId == member else { await end("Sign in again"); return }
            var request = URLRequest(url: base.appendingPathComponent("diet-logging/widget-voice"))
            request.httpMethod = "POST"
            request.timeoutInterval = 35
            request.httpShouldHandleCookies = false
            request.setValue("zenith_session=" + cookie.value, forHTTPHeaderField:"Cookie")
            request.setValue("audio/mp4", forHTTPHeaderField:"Content-Type")
            request.setValue(member, forHTTPHeaderField:"x-zenith-member")
            request.setValue(url.deletingPathExtension().lastPathComponent.lowercased(), forHTTPHeaderField:"x-zenith-meal")
            request.httpBody = try Data(contentsOf: url)
            let config = URLSessionConfiguration.ephemeral
            config.httpShouldSetCookies = false
            let client = URLSession(configuration: config)
            defer { client.finishTasksAndInvalidate() }
            let (data, response) = try await client.data(for: request)
            guard let http = response as? HTTPURLResponse, http.statusCode == 200,
                  let result = try JSONSerialization.jsonObject(with: data) as? [String:Any],
                  result["saved"] as? Bool == true else {
                await end((response as? HTTPURLResponse)?.statusCode == 422 ? "Unclear, try again" : "Check meal log")
                return
            }
            if var snapshot = ZenithWidgetStore.snapshot, snapshot.memberId == member,
               let values = result["nutrition"] as? [String:Any] {
                snapshot.calories = values["calories"] as? Int
                snapshot.calorieTarget = values["calorieTarget"] as? Int
                snapshot.calorieDate = values["calorieDate"] as? String
                snapshot.caloriesPending = values["caloriesPending"] as? Bool
                snapshot.macroGrams = values["macroGrams"] as? [String]
                snapshot.macrosPartial = values["macrosPartial"] as? Bool
                try? ZenithWidgetStore.write("snapshot", JSONEncoder().encode(snapshot))
            }
            await end("Meal saved")
        } catch { await end("Check meal log") }
    }
}
