import UIKit
import Capacitor
import WebKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        if window == nil { window = UIWindow(windowScene: windowScene) }
        if !(window?.rootViewController is ZenithBridgeViewController) {
            window?.rootViewController = ZenithBridgeViewController()
        }
        window?.makeKeyAndVisible()
        #if targetEnvironment(simulator)
        _ = openMeal(URL(string: "zenithfitness://voice")!)
        DispatchQueue.main.asyncAfter(deadline:.now()+25) {
            self.openMeal(URL(string: "zenithfitness://meal")!)
        }
        #endif

        for context in connectionOptions.urlContexts {
            if openMeal(context.url) { return }
        }
        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        for context in URLContexts {
            if openMeal(context.url) { return }
        }
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }

    // Load the meal URL before a dashboard redirect can swallow a cold launch.
    @discardableResult
    func openMeal(_ url: URL) -> Bool {
        guard MealShortcut.enqueue(url) else { return false }
        guard let vc = window?.rootViewController as? ZenithBridgeViewController else { return true }
        vc.loadViewIfNeeded()
        guard let web = vc.webView, let base = vc.bridge?.config.serverURL,
              var destination = URLComponents(url: base, resolvingAgainstBaseURL: false) else { return true }
        destination.path = "/diet-logging"
        destination.query = url.host == "voice" ? "voice=1" : "voice=0"
        destination.fragment = "log-meal"
        if let target = destination.url {
            web.stopLoading()
            web.load(URLRequest(url: target))
        }
        return true
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        StepTrackingCoordinator.shared.enterForeground()
    }

    func sceneDidEnterBackground(_ scene: UIScene) {
        StepTrackingCoordinator.shared.enterBackground()
    }
}
