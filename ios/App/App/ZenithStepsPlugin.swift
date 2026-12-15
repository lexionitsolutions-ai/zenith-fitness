import Foundation
import Capacitor
import CoreMotion
import Photos
import UIKit
import WebKit

@objc(ZenithStepsPlugin)
public class ZenithStepsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ZenithStepsPlugin"
    public let jsName = "ZenithSteps"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveDietPdf", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shareStory", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveStory", returnType: CAPPluginReturnPromise)
    ]
    private let permissionPedometer = CMPedometer()
    private var coordinator: StepTrackingCoordinator { .shared }

    override public func load() {
        DispatchQueue.main.async {
            self.coordinator.refreshSession = { [weak self] completion in
                guard let self = self else { completion(); return }
                self.updateSession(completion: completion)
            }
        }
    }

    @objc func getState(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(self.coordinator.state()) }
    }

    @objc func start(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.coordinator.available else { call.reject("Step counting is unavailable on this device."); return }
            guard let memberId = call.getString("memberId"), UUID(uuidString: memberId) != nil,
                  let server = self.bridge?.config.serverURL,
                  var origin = URLComponents(url: server, resolvingAgainstBaseURL: false),
                  origin.scheme == "https", origin.host != nil, origin.user == nil, origin.password == nil else {
                call.reject("A member login and secure Zenith server are required."); return
            }
            origin.path = ""; origin.query = nil; origin.fragment = nil
            guard let originString = origin.url?.absoluteString else { call.reject("Invalid Zenith server."); return }
            switch CMPedometer.authorizationStatus() {
            case .authorized:
                self.begin(memberId: memberId, origin: originString, call: call)
            case .notDetermined:
                guard call.getBool("requestPermission") == true else { call.resolve(self.coordinator.state()); return }
                let now = Date()
                // Core Motion presents its system permission prompt on the
                // first query. Do not trigger it during ordinary page loading.
                self.permissionPedometer.queryPedometerData(from: now.addingTimeInterval(-1), to: now) { _, _ in
                    DispatchQueue.main.async {
                        guard self.coordinator.permitted else { call.reject("Allow Zenith in Settings > Privacy & Security > Motion & Fitness to count steps."); return }
                        self.begin(memberId: memberId, origin: originString, call: call)
                    }
                }
            default:
                if call.getBool("requestPermission") == true { call.reject("Allow Zenith in Settings > Privacy & Security > Motion & Fitness to count steps.") }
                else { call.resolve(self.coordinator.state()) }
            }
        }
    }

    private func begin(memberId: String, origin: String, call: CAPPluginCall) {
        coordinator.bind(memberId: memberId, origin: origin)
        updateSession {
            self.coordinator.enterForeground()
            call.resolve(self.coordinator.state())
        }
    }

    private func updateSession(completion: @escaping () -> Void) {
        guard let memberId = coordinator.memberId, let origin = coordinator.origin,
              let host = URL(string: origin)?.host,
              let cookies = bridge?.webView?.configuration.websiteDataStore.httpCookieStore else { completion(); return }
        cookies.getAllCookies { values in
            DispatchQueue.main.async {
                guard self.coordinator.memberId == memberId, self.coordinator.origin == origin else { completion(); return }
                let cookie = values.first { cookie in
                    let domain = cookie.domain.trimmingCharacters(in: CharacterSet(charactersIn: "."))
                    return cookie.name == "zenith_session" && cookie.isSecure && cookie.path == "/"
                        && (host == domain || host.hasSuffix("." + domain))
                        && (cookie.expiresDate == nil || cookie.expiresDate! > Date())
                }
                if let cookie = cookie {
                    do { try StepSessionStore.save(StepSession(memberId: memberId, origin: origin, cookie: cookie.value)) }
                    catch { StepSessionStore.clear() }
                } else { StepSessionStore.clear() }
                completion()
            }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.coordinator.stop(); call.resolve() }
    }

    private func imageData(_ call: CAPPluginCall) -> Data? {
        guard let base64 = call.getString("base64"), base64.utf8.count <= 16000000,
              let data = Data(base64Encoded: base64),
              data.starts(with: [137, 80, 78, 71, 13, 10, 26, 10]), UIImage(data: data) != nil else { return nil }
        return data
    }

    @objc func saveDietPdf(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let encoded = call.getString("base64"), encoded.utf8.count <= 16000000, let data = Data(base64Encoded: encoded), data.starts(with: Data("%PDF-".utf8)), let presenter = self.bridge?.viewController else { call.reject("Couldn't prepare the PDF."); return }
            let file = FileManager.default.temporaryDirectory.appendingPathComponent("Zenith-Diet-Plan-\(UUID().uuidString).pdf")
            do { try data.write(to: file, options: .atomic) }
            catch { call.reject("Couldn't prepare the PDF."); return }
            let share = UIActivityViewController(activityItems: [file], applicationActivities: nil)
            share.popoverPresentationController?.sourceView = presenter.view
            share.popoverPresentationController?.sourceRect = CGRect(x: presenter.view.bounds.midX, y: presenter.view.bounds.midY, width: 1, height: 1)
            share.popoverPresentationController?.permittedArrowDirections = []
            share.completionWithItemsHandler = { _, completed, _, error in
                try? FileManager.default.removeItem(at: file)
                if error != nil { call.reject("Couldn't share the PDF. Try saving it first.") }
                else { call.resolve(["cancelled": !completed]) }
            }
            presenter.present(share, animated: true)
        }
    }

    @objc func shareStory(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let data = self.imageData(call), let presenter = self.bridge?.viewController else { call.reject("Couldn't prepare your image."); return }
            let file = FileManager.default.temporaryDirectory.appendingPathComponent("zenith-steps-\(UUID().uuidString).png")
            do { try data.write(to: file, options: .atomic) }
            catch { call.reject("Couldn't prepare your image."); return }
            let share = UIActivityViewController(activityItems: [file], applicationActivities: nil)
            share.popoverPresentationController?.sourceView = presenter.view
            share.popoverPresentationController?.sourceRect = CGRect(x: presenter.view.bounds.midX, y: presenter.view.bounds.midY, width: 1, height: 1)
            share.popoverPresentationController?.permittedArrowDirections = []
            share.completionWithItemsHandler = { _, completed, _, error in
                try? FileManager.default.removeItem(at: file)
                if error != nil { call.reject("Couldn't share this image. Try saving it first.") }
                else { call.resolve(["cancelled": !completed]) }
            }
            presenter.present(share, animated: true)
        }
    }

    @objc func saveStory(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let data = self.imageData(call) else { call.reject("Couldn't prepare your image."); return }
            PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
                guard status == .authorized || status == .limited else { call.reject("Allow Zenith to add photos in Settings, then try again."); return }
                PHPhotoLibrary.shared().performChanges({
                    let request = PHAssetCreationRequest.forAsset()
                    let options = PHAssetResourceCreationOptions()
                    options.originalFilename = "Zenith-step-achievement.png"
                    request.addResource(with: .photo, data: data, options: options)
                }, completionHandler: { success, _ in
                    if success { call.resolve() } else { call.reject("Couldn't save your achievement. Check available storage and try again.") }
                })
            }
        }
    }
}
