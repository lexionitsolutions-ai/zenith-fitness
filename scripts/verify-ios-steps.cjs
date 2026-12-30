process.env.CAPACITOR_SERVER_URL='http://localhost:8732/membership';
// Configuration checks run on any OS; --build also compiles/tests on macOS.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const plist = require('plist');
const xcode = require('xcode');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const unquote = value => String(value).replace(/^"|"$/g, '');
function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `${command} failed`);
}

function verify() {
  const info = plist.parse(read('ios/App/App/Info.plist'));
  assert.ok(info.NSMotionUsageDescription.includes('steps'));
  assert.ok(info.NSPhotoLibraryAddUsageDescription.includes('Photos'));
  assert.ok(info.UIBackgroundModes.includes('fetch'));
  const coordinator = read('ios/App/App/StepTrackingCoordinator.swift');
  const backgroundID = coordinator.match(/backgroundTaskID = "([^"]+)"/)[1];
  assert.ok(info.BGTaskSchedulerPermittedIdentifiers.includes(backgroundID));
  const project = xcode.project(path.join(root, 'ios/App/App.xcodeproj/project.pbxproj'));
  project.parseSync();
  const objects = project.hash.project.objects;
  const app = project.getFirstTarget().firstTarget;
  const phases = app.buildPhases.map(phase => phase.value);
  const files = phaseType => phases.flatMap(id => objects[phaseType]?.[id]?.files || [])
    .map(entry => objects.PBXBuildFile[entry.value]?.fileRef)
    .map(id => objects.PBXFileReference[id]).filter(Boolean).map(file => unquote(file.path));
  const sources = files('PBXSourcesBuildPhase');
  for (const file of ['StepDay.swift', 'StepSessionStore.swift', 'StepTrackingCoordinator.swift', 'ZenithStepsPlugin.swift', 'ZenithBridgeViewController.swift', 'ZenithMessagingPlugin.swift']) {
    assert.equal(sources.filter(item => item === file).length, 1, `${file} must compile in the App target exactly once`);
    assert.ok(fs.existsSync(path.join(root, 'ios/App/App', file)));
  }
  assert.ok(files('PBXResourcesBuildPhase').includes('PrivacyInfo.xcprivacy'));
  const privacy = plist.parse(read('ios/App/App/PrivacyInfo.xcprivacy'));
  assert.ok(privacy.NSPrivacyAccessedAPITypes.some(type => type.NSPrivacyAccessedAPIType === 'NSPrivacyAccessedAPICategoryUserDefaults'));
  assert.ok(privacy.NSPrivacyCollectedDataTypes.some(type => type.NSPrivacyCollectedDataType === 'NSPrivacyCollectedDataTypeFitness'));
  assert.match(read('ios/App/App/SceneDelegate.swift'), /rootViewController = ZenithBridgeViewController\(\)/);
  assert.match(read('ios/App/App/ZenithBridgeViewController.swift'), /registerPluginInstance\(ZenithStepsPlugin\(\)\)/);
  assert.match(read('ios/App/App/ZenithBridgeViewController.swift'), /registerPluginInstance\(ZenithMessagingPlugin\(\)\)/);
  assert.ok(info.UIBackgroundModes.includes('remote-notification'));
  assert.equal(info.FirebaseAppDelegateProxyEnabled, false);
  const entitlements = plist.parse(read('ios/App/App/App.entitlements'));
  assert.equal(entitlements['aps-environment'], '$(APS_ENVIRONMENT)');
  assert.ok(Object.values(objects.XCRemoteSwiftPackageReference || {}).some(value => typeof value === 'object' && String(value.repositoryURL).includes('firebase-ios-sdk')));
  assert.match(read('ios/App/App/Base.lproj/Main.storyboard'), /customClass="ZenithBridgeViewController"/);
  assert.match(read('ios/App/App/AppDelegate.swift'), /registerBackgroundRefresh\(\)/);
  assert.ok(!read('ios/App/CapApp-SPM/Package.swift').includes('\\'), 'Swift package paths must also work on macOS');
  assert.ok(!read('ios/App/App.xcodeproj/project.pbxproj').includes('= undefined;'));
  console.log('PASS: iOS sources, plugin registration, scene lifecycle, motion/Photos permissions, background task, privacy manifest and portable package paths');
}

try {
  if (process.argv.includes('--build')) {
    assert.equal(process.platform, 'darwin', 'Native iOS compilation requires macOS and Xcode 26+.');
    run('npx', ['cap', 'sync', 'ios']);
    run('node', ['scripts/prepare-ios-firebase.cjs']);
  }
  verify();
  if (process.argv.includes('--build')) {
    const output = path.join(root, 'output/ios-steps-qa'); fs.mkdirSync(output, { recursive: true });
    const executable = path.join(output, 'step-day-tests');
    run('xcrun', ['swiftc', 'ios/App/App/StepDay.swift', 'ios/Tests/main.swift', '-o', executable]);
    run(executable, []);
    const widgetTests = path.join(output, 'widget-tests');
    run('xcrun', ['swiftc', 'ios/App/Shared/WidgetStore.swift', 'ios/Tests/WidgetTests.swift', '-o', widgetTests]);
    run(widgetTests, []);
    run('xcodebuild', ['-project', 'ios/App/App.xcodeproj', '-scheme', 'App', '-configuration', 'Debug',
      '-sdk', 'iphonesimulator', '-destination', 'generic/platform=iOS Simulator', 'CODE_SIGNING_ALLOWED=NO',
      '-derivedDataPath', path.join(output, 'DerivedData'), 'build']);
  } else {
    console.log('Native Swift compilation and device behavior are not checked by this configuration-only run. On macOS: node scripts/verify-ios-steps.cjs --build');
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }
