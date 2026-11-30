import Capacitor
import FirebaseCore
import FirebaseMessaging

@objc(ZenithMessagingPlugin)
public class ZenithMessagingPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ZenithMessagingPlugin"
    public let jsName = "ZenithMessaging"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getToken", returnType: CAPPluginReturnPromise)
    ]

    override public func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(tokenChanged(_:)), name: .zenithFCMTokenChanged, object: nil)
    }

    deinit { NotificationCenter.default.removeObserver(self) }

    @objc private func tokenChanged(_ notification: Notification) {
        guard let token = notification.object as? String else { return }
        notifyListeners("tokenChanged", data: ["token": token], retainUntilConsumed: true)
    }

    @objc func getToken(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard FirebaseApp.app() != nil else {
                call.reject("Firebase iPhone configuration is missing from this build.", "FCM_NOT_CONFIGURED"); return
            }
            guard Messaging.messaging().apnsToken != nil else {
                call.reject("Apple push registration is not ready. Allow notifications and try again.", "APNS_NOT_READY"); return
            }
            Messaging.messaging().isAutoInitEnabled = true
            Messaging.messaging().token { token, error in
                guard error == nil, let token = token, !token.isEmpty else {
                    call.reject("Couldn't obtain the Firebase notification token. Try reopening Zenith.", "FCM_TOKEN_FAILED"); return
                }
                call.resolve(["token": token])
            }
        }
    }
}
