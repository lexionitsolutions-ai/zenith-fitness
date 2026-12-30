import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        for context in connectionOptions.urlContexts {
            if MealShortcut.enqueue(context.url) { break }
        }
        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = ZenithBridgeViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        for context in URLContexts {
            if MealShortcut.enqueue(context.url) { return }
        }
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        StepTrackingCoordinator.shared.enterForeground()
    }

    func sceneDidEnterBackground(_ scene: UIScene) {
        StepTrackingCoordinator.shared.enterBackground()
    }
}
