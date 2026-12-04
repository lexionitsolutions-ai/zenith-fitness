#!/bin/bash
set -euo pipefail
out=output/ios-widget-qa
mkdir -p "$out/Preview.app"
python3 - <<'PY'
from pathlib import Path
import plistlib
p=Path('output/ios-widget-qa')
source=Path('ios/App/ZenithWidget/ZenithWidget.swift').read_text().split('@main\nstruct ZenithFitnessWidget')[0]
source=source.replace('@Environment(\\.widgetFamily) private var family', 'let family: WidgetFamily')
(p/'WidgetViews.swift').write_text(source)
(p/'Preview.app/Info.plist').write_bytes(plistlib.dumps({'CFBundleIdentifier':'com.zenithfitness.widgetpreview','CFBundleExecutable':'Preview','CFBundlePackageType':'APPL','CFBundleName':'Widget Preview','CFBundleVersion':'1','CFBundleShortVersionString':'1','UILaunchScreen':{},'LSRequiresIPhoneOS':True}))
PY
cat > "$out/PreviewApp.swift" <<'SWIFT'
import UIKit
import SwiftUI
import WidgetKit
@main class PreviewApp: UIResponder, UIApplicationDelegate {
 var window: UIWindow?
 func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey:Any]?) -> Bool {
  let now=Date();let formatter=DateFormatter();formatter.dateFormat="yyyy-MM-dd";formatter.timeZone=TimeZone(identifier:"Asia/Kolkata")
  let snapshot=ZenithWidgetSnapshot(memberId:"preview",streak:12,steps:8240,businessDate:formatter.string(from:now),updatedAt:"",streakExpiresAt:nil)
  let w=UIWindow(frame:UIScreen.main.bounds)
  let view=VStack(spacing:20){Text("ZENITH FITNESS").font(.headline);Text("Native widget rendering").font(.subheadline);HStack(spacing:12){card(snapshot,.systemSmall,170,170,false);card(snapshot,.systemSmall,170,170,true)};card(snapshot,.systemMedium,352,170,false);card(snapshot,.systemLarge,352,290,false)}.frame(maxWidth:.infinity,maxHeight:.infinity).background(Color(red:0.91,green:0.92,blue:0.90))
  w.rootViewController=UIHostingController(rootView:view);window=w;w.makeKeyAndVisible();return true
 }
 func card(_ data:ZenithWidgetSnapshot,_ family:WidgetFamily,_ width:CGFloat,_ height:CGFloat,_ steps:Bool)->some View {
  ZenithWidgetView(entry:ZenithEntry(date:Date(),snapshot:data,steps:steps),family:family).padding(16).frame(width:width,height:height).background(Color(red:0.028,green:0.106,blue:0.079),in:RoundedRectangle(cornerRadius:24))
 }
}
SWIFT
arch=$(uname -m)
sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
xcrun swiftc -sdk "$sdk" -target "$arch-apple-ios17.0-simulator" ios/App/Shared/WidgetStore.swift "$out/WidgetViews.swift" "$out/PreviewApp.swift" -o "$out/Preview.app/Preview"
assets=output/ios-steps-qa/DerivedData/Build/Products/Debug-iphonesimulator/App.app/PlugIns/ZenithWidget.appex/Assets.car
cp "$assets" "$out/Preview.app/Assets.car"
device=$(xcrun simctl list devices available -j | python3 -c 'import json,sys;d=json.load(sys.stdin);print(next(v["udid"] for vs in d["devices"].values() for v in vs if v["name"].startswith("iPhone")))')
xcrun simctl boot "$device" || true
xcrun simctl bootstatus "$device" -b
xcrun simctl install "$device" "$out/Preview.app"
xcrun simctl launch "$device" com.zenithfitness.widgetpreview
sleep 4
xcrun simctl io "$device" screenshot "$out/iphone-widget-native-preview.png"
