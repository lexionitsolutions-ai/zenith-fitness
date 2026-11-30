import Foundation
import UIKit
import CoreMotion
import BackgroundTasks

private struct StepBinding: Codable {
    let memberId: String
    let origin: String
    let enabledAt: Date
    var days: [String: Int] = [:]
    var uploaded: [String: Int] = [:]
    var lastSyncedAt: Date?
}

// Do not forward a login cookie if a server response redirects elsewhere.
private final class StepRedirectGuard: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

// All state transitions and disk writes happen on the main queue. Pedometer
// and network callbacks reenter that queue and check the account generation.
final class StepTrackingCoordinator {
    static let shared = StepTrackingCoordinator()
    static let backgroundTaskID = "com.zenithfitness.app.steps.refresh"
    private let stateKey = "zenith.steps.binding.v1"
    private let pedometer = CMPedometer()
    private let redirectGuard = StepRedirectGuard()
    private var binding: StepBinding?
    private var generation = UUID()
    private var historyID: UUID?
    private var historyWaiters: [(Bool) -> Void] = []
    private var networkTask: URLSessionDataTask?
    private var uploadID: UUID?
    private var lastUploadAttempt = Date.distantPast
    private var liveDay: String?
    private var timer: Timer?
    // Supplied by the Capacitor bridge while the WebView exists. A background
    // cold launch uses only the account-bound credential in the Keychain.
    var refreshSession: ((@escaping () -> Void) -> Void)?

    private lazy var network: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieStorage = nil
        config.urlCache = nil
        config.timeoutIntervalForRequest = 15
        config.timeoutIntervalForResource = 20
        return URLSession(configuration: config, delegate: redirectGuard, delegateQueue: nil)
    }()

    private init() {
        if let data = UserDefaults.standard.data(forKey: stateKey) {
            binding = try? JSONDecoder().decode(StepBinding.self, from: data)
        }
        // Keychain items can survive uninstall. Never adopt one without the
        // matching installation's member binding and explicit motion consent.
        if binding == nil { StepSessionStore.clear() }
    }

    var memberId: String? { binding?.memberId }
    var origin: String? { binding?.origin }
    var permitted: Bool { CMPedometer.authorizationStatus() == .authorized }
    var available: Bool { CMPedometer.isStepCountingAvailable() }

    func state() -> [String: Any] {
        let date = StepDay.key(Date())
        var result: [String: Any] = [
            "available": available, "enabled": binding != nil, "permitted": permitted,
            "steps": binding?.days[date] ?? 0, "businessDate": date,
            "lastSyncedAt": (binding?.lastSyncedAt?.timeIntervalSince1970 ?? 0) * 1000
        ]
        if let memberId = binding?.memberId { result["memberId"] = memberId }
        return result
    }

    func bind(memberId: String, origin: String) {
        if binding?.memberId != memberId || binding?.origin != origin {
            stop()
            binding = StepBinding(memberId: memberId, origin: origin, enabledAt: Date())
            persist()
        }
    }

    private func persist() {
        if let binding = binding, let data = try? JSONEncoder().encode(binding) {
            UserDefaults.standard.set(data, forKey: stateKey)
        } else { UserDefaults.standard.removeObject(forKey: stateKey) }
    }

    func stop() {
        generation = UUID()
        stopLive()
        networkTask?.cancel(); networkTask = nil; uploadID = nil
        finishHistory(false)
        binding = nil
        lastUploadAttempt = .distantPast
        persist()
        StepSessionStore.clear()
        BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: Self.backgroundTaskID)
    }

    func enterForeground() {
        guard binding != nil, permitted, UIApplication.shared.applicationState == .active else { return }
        let resume = { [weak self] in
            guard let self = self, self.binding != nil, self.permitted, UIApplication.shared.applicationState == .active else { return }
            self.startLive()
            self.refreshHistoryAndSync { _ in }
            self.scheduleBackgroundRefresh()
        }
        if let refreshSession = refreshSession { refreshSession(resume) } else { resume() }
    }

    func enterBackground() {
        guard binding != nil else { return }
        stopLive()
        scheduleBackgroundRefresh()
        // Finish a bounded catch-up before iOS suspends us. The OS continues
        // gathering motion history independently of this execution window.
        var backgroundID = UIBackgroundTaskIdentifier.invalid
        backgroundID = UIApplication.shared.beginBackgroundTask(withName: "Zenith step sync") { [weak self] in
            self?.cancelWork()
            if backgroundID != .invalid { UIApplication.shared.endBackgroundTask(backgroundID); backgroundID = .invalid }
        }
        refreshHistoryAndSync { _ in
            if backgroundID != .invalid { UIApplication.shared.endBackgroundTask(backgroundID); backgroundID = .invalid }
        }
    }

    private func stopLive() {
        timer?.invalidate(); timer = nil
        pedometer.stopUpdates(); liveDay = nil
    }

    private func startLive() {
        guard let binding = binding, permitted, available else { return }
        let now = Date()
        let day = StepDay.key(now)
        if liveDay != day {
            pedometer.stopUpdates()
            liveDay = day
            let token = generation
            let from = max(StepDay.calendar.startOfDay(for: now), binding.enabledAt)
            pedometer.startUpdates(from: from) { [weak self] data, error in
                DispatchQueue.main.async {
                    guard let self = self, self.generation == token, self.liveDay == day else { return }
                    guard error == nil, let data = data else {
                        if !self.permitted { self.stopLive() }
                        return
                    }
                    if StepDay.key(data.endDate) != day || StepDay.key(Date()) != day {
                        self.startLive()
                        self.refreshHistoryAndSync { _ in }
                        return
                    }
                    self.record(steps: data.numberOfSteps.intValue, day: day)
                }
            }
        }
        if timer == nil {
            timer = Timer.scheduledTimer(withTimeInterval: 30, repeats: true) { [weak self] _ in
                guard let self = self else { return }
                if self.liveDay != StepDay.key(Date()) {
                    self.startLive(); self.refreshHistoryAndSync { _ in }
                } else { self.upload(force: false) { _ in } }
            }
        }
    }

    private func record(steps: Int, day: String) {
        guard var value = binding else { return }
        value.days = StepDay.merge(steps, into: value.days, day: day, now: Date())
        value.uploaded = value.uploaded.filter { value.days[$0.key] != nil }
        binding = value
        persist()
    }

    func refreshHistoryAndSync(completion: @escaping (Bool) -> Void) {
        guard let binding = binding, permitted, available else { completion(false); return }
        historyWaiters.append(completion)
        if historyID != nil { return }
        let id = UUID(); historyID = id
        let token = generation
        let ranges = StepDay.ranges(now: Date(), enabledAt: binding.enabledAt)
        func next(_ index: Int) {
            guard self.historyID == id, self.generation == token else { return }
            guard index < ranges.count else {
                self.upload(force: true) { success in
                    if self.historyID == id { self.finishHistory(success) }
                }
                return
            }
            let range = ranges[index]
            self.pedometer.queryPedometerData(from: range.start, to: range.end) { [weak self] data, error in
                DispatchQueue.main.async {
                    guard let self = self, self.historyID == id, self.generation == token else { return }
                    guard error == nil, let data = data else { self.finishHistory(false); return }
                    self.record(steps: data.numberOfSteps.intValue, day: range.businessDate)
                    next(index + 1)
                }
            }
        }
        next(0)
    }

    private func finishHistory(_ success: Bool) {
        historyID = nil
        let callbacks = historyWaiters; historyWaiters.removeAll()
        callbacks.forEach { $0(success) }
    }

    private func cancelWork() {
        networkTask?.cancel(); networkTask = nil; uploadID = nil
        finishHistory(false)
    }

    private func upload(force: Bool, completion: @escaping (Bool) -> Void) {
        guard let snapshot = binding, permitted,
              let credential = StepSessionStore.read(), credential.memberId == snapshot.memberId,
              credential.origin == snapshot.origin, let originURL = URL(string: snapshot.origin),
              originURL.scheme == "https" else { completion(false); return }
        guard networkTask == nil else { completion(false); return }
        if !force && Date().timeIntervalSince(lastUploadAttempt) < 30 { completion(true); return }
        let today = StepDay.key(Date())
        let oldest = StepDay.key(StepDay.calendar.date(byAdding: .day, value: -6, to: StepDay.calendar.startOfDay(for: Date()))!)
        let reevaluate = force || Date().timeIntervalSince(snapshot.lastSyncedAt ?? .distantPast) > 300
        let rows = snapshot.days.sorted { $0.key < $1.key }.filter {
            $0.key >= oldest && $0.key <= today && ($0.value != snapshot.uploaded[$0.key] || (reevaluate && $0.key == today))
        }.map { ["businessDate": $0.key, "steps": $0.value] as [String: Any] }
        guard !rows.isEmpty else { completion(true); return }
        var request = URLRequest(url: originURL.appendingPathComponent("api/member/steps"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("zenith_session=\(credential.cookie)", forHTTPHeaderField: "Cookie")
        request.httpBody = try? JSONSerialization.data(withJSONObject: ["memberId": snapshot.memberId, "readings": rows])
        let token = generation
        let id = UUID(); uploadID = id
        lastUploadAttempt = Date()
        let task = network.dataTask(with: request) { [weak self] data, response, error in
            DispatchQueue.main.async {
                guard let self = self, self.generation == token, self.uploadID == id else { completion(false); return }
                self.networkTask = nil; self.uploadID = nil
                let status = (response as? HTTPURLResponse)?.statusCode
                if status == 401 || status == 409 { StepSessionStore.clear() }
                let body = data.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]
                guard error == nil, status == 200, body?["success"] as? Bool == true else { completion(false); return }
                for row in rows {
                    if let day = row["businessDate"] as? String, let steps = row["steps"] as? Int {
                        self.binding?.uploaded[day] = steps
                    }
                }
                self.binding?.lastSyncedAt = Date()
                self.persist()
                completion(true)
            }
        }
        networkTask = task; task.resume()
    }

    func registerBackgroundRefresh() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: Self.backgroundTaskID, using: .main) { task in
            guard let refresh = task as? BGAppRefreshTask else { task.setTaskCompleted(success: false); return }
            self.scheduleBackgroundRefresh()
            var finished = false
            let complete: (Bool) -> Void = { success in
                guard !finished else { return }
                finished = true
                refresh.setTaskCompleted(success: success)
            }
            refresh.expirationHandler = {
                DispatchQueue.main.async { self.cancelWork(); complete(false) }
            }
            self.refreshHistoryAndSync(completion: complete)
        }
    }

    private func scheduleBackgroundRefresh() {
        guard binding != nil, permitted, UIApplication.shared.backgroundRefreshStatus == .available else { return }
        let request = BGAppRefreshTaskRequest(identifier: Self.backgroundTaskID)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
        // iOS chooses when to run this request. Historical catch-up also runs
        // whenever the member next opens the app if no background time is given.
        try? BGTaskScheduler.shared.submit(request)
    }
}
