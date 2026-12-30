#!/bin/bash
set -euo pipefail
out=output/ios-widget-qa
mkdir -p "$out/Preview.app"
python3 - <<'PY'
from pathlib import Path
import plistlib
p=Path('output/ios-widget-qa')
source=Path('ios/App/ZenithWidget/ZenithWidget.swift').read_text().split('@main\nstruct ZenithWidgets')[0]
source=source[:source.index('struct ZenithFitnessWidget: Widget')] + source[source.index('struct CalorieView: View'):source.index('struct ZenithCalorieWidget: Widget')]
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
  let snapshot=ZenithWidgetSnapshot(memberId:"preview",streak:12,steps:8240,businessDate:formatter.string(from:now),updatedAt:"",streakExpiresAt:nil,calories:1116,calorieTarget:2250,calorieDate:formatter.string(from:now),caloriesPending:false,voiceReady:true,macroGrams:["64/145-160","130/235-250","24/60-65","12/30-35"],macrosPartial:false)
  let w=UIWindow(frame:UIScreen.main.bounds)
  let view=VStack(spacing:14){HStack(spacing:12){card(snapshot,.systemSmall,166,166,false);ZenithWidgetView(entry:ZenithEntry(date:now,snapshot:snapshot,steps:true),family:.systemSmall).padding(16).frame(width:166,height:166).background(Color(red:0.028,green:0.106,blue:0.079),in:RoundedRectangle(cornerRadius:24))};card(snapshot,.systemMedium,344,160,false);card(snapshot,.systemLarge,344,320,false)}.frame(maxWidth:.infinity,maxHeight:.infinity).background(Color(red:0.90,green:0.92,blue:0.89))
  w.rootViewController=UIHostingController(rootView:view);window=w;w.makeKeyAndVisible();return true
 }
 func card(_ data:ZenithWidgetSnapshot,_ family:WidgetFamily,_ width:CGFloat,_ height:CGFloat,_ steps:Bool)->some View {
  CalorieView(family:family,entry:ZenithEntry(date:Date(),snapshot:data,steps:steps,mealStatus:family == .systemSmall ? nil : MealStatus(member:"preview",status:family == .systemMedium ? "Listening" : "Meal saved",date:Date()))).padding(16).frame(width:width,height:height).background(Color(red:0.028,green:0.106,blue:0.079),in:RoundedRectangle(cornerRadius:24))
 }
}
SWIFT
arch=$(uname -m)
sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
xcrun swiftc -sdk "$sdk" -target "$arch-apple-ios18.0-simulator" ios/App/Shared/WidgetStore.swift "$out/WidgetViews.swift" "$out/PreviewApp.swift" -o "$out/Preview.app/Preview"
assets=output/ios-steps-qa/DerivedData/Build/Products/Debug-iphonesimulator/App.app/PlugIns/ZenithWidget.appex/Assets.car
cp "$assets" "$out/Preview.app/Assets.car"
device=$(xcrun simctl list devices available -j | python3 -c 'import json,sys;d=json.load(sys.stdin);print(next(v["udid"] for vs in d["devices"].values() for v in vs if v["name"].startswith("iPhone") and "Pro Max" in v["name"]))')
xcrun simctl boot "$device" || true
xcrun simctl bootstatus "$device" -b
xcrun simctl install "$device" "$out/Preview.app"
xcrun simctl launch "$device" com.zenithfitness.widgetpreview
sleep 4
xcrun simctl io "$device" screenshot "$out/iphone-widget-native-preview.png"

node scripts/scene-fixture.cjs > "$out/routes.log" 2>&1 &
server=$!
trap 'kill "$server" || true; cat "$out/routes.log"' EXIT
app=output/ios-steps-qa/DerivedData/Build/Products/Debug-iphonesimulator/App.app
/usr/libexec/PlistBuddy -c 'Print :server:url' "$app/capacitor.config.json" || true
xcrun simctl install "$device" "$app"
xcrun simctl launch "$device" com.zenithfitness.app -testvoice
sleep 36
xcrun simctl spawn "$device" defaults read com.zenithfitness.app simStarted || true
xcrun simctl spawn "$device" defaults read com.zenithfitness.app zenithMealLaunch || true
for mode in voice meal; do
  grep -q "PASS $mode" "$out/routes.log" || xcrun simctl openurl "$device" "zenithfitness://$mode"
  for attempt in {1..15}; do
    grep -q "PASS $mode" "$out/routes.log" && break
    sleep 1
  done
  grep -q "PASS $mode" "$out/routes.log"
done
