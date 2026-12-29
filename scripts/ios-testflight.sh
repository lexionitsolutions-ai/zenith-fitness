#!/bin/bash
# Only invoked by an explicit TestFlight workflow selection. No secrets are
# echoed or uploaded as public build artifacts.
set -euo pipefail
umask 077
for setting in APPLE_TEAM_ID IOS_DISTRIBUTION_P12_BASE64 IOS_DISTRIBUTION_P12_PASSWORD IOS_APPSTORE_PROFILE_BASE64 APP_STORE_CONNECT_KEY_ID APP_STORE_CONNECT_ISSUER_ID APP_STORE_CONNECT_PRIVATE_KEY; do
  if [ -z "${!setting:-}" ]; then echo "Missing required GitHub secret/variable: $setting"; exit 1; fi
done
if [[ ! "$APP_STORE_CONNECT_KEY_ID" =~ ^[A-Za-z0-9]+$ ]]; then echo 'Invalid App Store Connect key ID.'; exit 1; fi
if [ ! -f ios/App/App/GoogleService-Info.plist ]; then echo 'Add FIREBASE_IOS_CONFIG_BASE64 before building the installable iPhone app.'; exit 1; fi
signing_dir=$(mktemp -d "${RUNNER_TEMP:-/tmp}/zenith-signing.XXXXXX")
signing_keychain="$signing_dir/build.keychain-db"
signing_password=$(openssl rand -hex 24)
profile_destination=''
widget_uuid=''
cleanup() {
  security delete-keychain "$signing_keychain" >/dev/null 2>&1 || true
  if [ -n "$widget_uuid" ]; then rm -f "$HOME/Library/MobileDevice/Provisioning Profiles/$widget_uuid.mobileprovision"; fi
  if [ -n "$profile_destination" ]; then rm -f "$profile_destination"; fi
  rm -f "$signing_dir/distribution.p12" "$signing_dir/app.mobileprovision" "$signing_dir/profile.plist" "$signing_dir/ExportOptions.plist" "$signing_dir/AuthKey_${APP_STORE_CONNECT_KEY_ID}.p8"
  rm -f "$signing_dir/widget.mobileprovision" "$signing_dir/widget-profile.plist"
  rmdir "$signing_dir" >/dev/null 2>&1 || true
}
trap cleanup EXIT
export SIGNING_DIR="$signing_dir"
python3 - <<'PY'
import os, base64, pathlib
folder=pathlib.Path(os.environ['SIGNING_DIR'])
folder.joinpath('distribution.p12').write_bytes(base64.b64decode(os.environ['IOS_DISTRIBUTION_P12_BASE64']))
folder.joinpath('app.mobileprovision').write_bytes(base64.b64decode(os.environ['IOS_APPSTORE_PROFILE_BASE64']))
folder.joinpath('AuthKey_'+os.environ['APP_STORE_CONNECT_KEY_ID']+'.p8').write_text(os.environ['APP_STORE_CONNECT_PRIVATE_KEY'])
PY
security create-keychain -p "$signing_password" "$signing_keychain" >/dev/null
security unlock-keychain -p "$signing_password" "$signing_keychain" >/dev/null
security set-keychain-settings -lut 21600 "$signing_keychain"
security import "$signing_dir/distribution.p12" -k "$signing_keychain" -P "$IOS_DISTRIBUTION_P12_PASSWORD" -T /usr/bin/codesign >/dev/null
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$signing_password" "$signing_keychain" >/dev/null
security list-keychains -d user -s "$signing_keychain"
security cms -D -i "$signing_dir/app.mobileprovision" > "$signing_dir/profile.plist"
node scripts/apple-widget-profile.cjs
security cms -D -i "$signing_dir/widget.mobileprovision" > "$signing_dir/widget-profile.plist"
python3 - <<'PY'
import os, pathlib, plistlib, uuid
folder=pathlib.Path(os.environ['SIGNING_DIR'])
profile=plistlib.loads(folder.joinpath('profile.plist').read_bytes())
assert str(uuid.UUID(profile['UUID'])).upper()==profile['UUID'].upper(), 'Invalid provisioning profile UUID'
assert os.environ['APPLE_TEAM_ID'] in profile['TeamIdentifier'], 'Provisioning profile belongs to a different team'
assert profile['Entitlements']['application-identifier'].endswith('.com.zenithfitness.app'), 'Provisioning profile belongs to a different app'
assert profile['Entitlements'].get('aps-environment')=='production', 'App Store profile must include production Push Notifications'
assert 'ProvisionedDevices' not in profile and not profile.get('ProvisionsAllDevices'), 'An App Store distribution profile is required'
widget=plistlib.loads(folder.joinpath('widget-profile.plist').read_bytes())
assert widget['Entitlements']['application-identifier'].endswith('.com.zenithfitness.app.widget')
options={'method':'app-store-connect','teamID':os.environ['APPLE_TEAM_ID'],'signingStyle':'manual','provisioningProfiles':{'com.zenithfitness.app':profile['Name']}}
options['provisioningProfiles']['com.zenithfitness.app.widget']=widget['Name']
folder.joinpath('ExportOptions.plist').write_bytes(plistlib.dumps(options))
PY
profile_uuid=$(/usr/libexec/PlistBuddy -c 'Print :UUID' "$signing_dir/profile.plist")
profile_name=$(/usr/libexec/PlistBuddy -c 'Print :Name' "$signing_dir/profile.plist")
profile_destination="$HOME/Library/MobileDevice/Provisioning Profiles/$profile_uuid.mobileprovision"
mkdir -p "$(dirname "$profile_destination")"
cp "$signing_dir/app.mobileprovision" "$profile_destination"
widget_uuid=$(/usr/libexec/PlistBuddy -c 'Print :UUID' "$signing_dir/widget-profile.plist")
widget_name=$(/usr/libexec/PlistBuddy -c 'Print :Name' "$signing_dir/widget-profile.plist")
cp "$signing_dir/widget.mobileprovision" "$HOME/Library/MobileDevice/Provisioning Profiles/$widget_uuid.mobileprovision"
identity=$(security find-identity -v -p codesigning "$signing_keychain" | awk -F '"' '/Apple Distribution|iPhone Distribution/ {print $2; exit}')
if [ -z "$identity" ]; then echo 'No usable Apple Distribution identity in the uploaded certificate.'; exit 1; fi
mkdir -p output/ios-testflight
build_number=$(( ${GITHUB_RUN_NUMBER:-1} + 100 ))
APPLE_SIGNING_IDENTITY="$identity" APPLE_PROFILE_NAME="$profile_name" APPLE_WIDGET_PROFILE_NAME="$widget_name" node scripts/prepare-ios-signing.cjs
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release -destination 'generic/platform=iOS' -archivePath output/ios-testflight/Zenith.xcarchive archive CURRENT_PROJECT_VERSION="$build_number" OTHER_CODE_SIGN_FLAGS="--keychain $signing_keychain"
xcodebuild -exportArchive -archivePath output/ios-testflight/Zenith.xcarchive -exportPath output/ios-testflight/export -exportOptionsPlist "$signing_dir/ExportOptions.plist"
ipa=$(find output/ios-testflight/export -maxdepth 1 -name '*.ipa' -print -quit)
if [ -z "$ipa" ]; then echo 'Xcode did not produce an IPA.'; exit 1; fi
API_PRIVATE_KEYS_DIR="$signing_dir" xcrun altool --upload-app --type ios --file "$ipa" --apiKey "$APP_STORE_CONNECT_KEY_ID" --apiIssuer "$APP_STORE_CONNECT_ISSUER_ID"
