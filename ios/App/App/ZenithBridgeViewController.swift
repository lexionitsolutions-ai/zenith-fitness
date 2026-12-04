import Capacitor

final class ZenithBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ZenithStepsPlugin())
        bridge?.registerPluginInstance(ZenithMessagingPlugin())
        bridge?.registerPluginInstance(ZenithWidgetPlugin())
    }
}
