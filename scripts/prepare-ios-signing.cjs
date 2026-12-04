// Apply distribution signing only to the app target, never to Swift packages.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const xcode = require('xcode');

const file = path.resolve(__dirname, '../ios/App/App.xcodeproj/project.pbxproj');
for (const name of ['APPLE_TEAM_ID', 'APPLE_SIGNING_IDENTITY', 'APPLE_PROFILE_NAME']) {
  assert.ok(process.env[name], `Missing ${name}`);
}
const project = xcode.project(file);
project.parseSync();
const objects = project.hash.project.objects;
const target = project.getFirstTarget().firstTarget;
const list = objects.XCConfigurationList[target.buildConfigurationList];
const configs = list.buildConfigurations.map(item => objects.XCBuildConfiguration[item.value]);
const release = configs.find(config => config.name.replace(/"/g, '') === 'Release');
assert.ok(release, 'App Release configuration was not found');
assert.equal(release.buildSettings.PRODUCT_BUNDLE_IDENTIFIER.replace(/"/g, ''), 'com.zenithfitness.app');
Object.assign(release.buildSettings, {
  CODE_SIGN_STYLE: 'Manual',
  DEVELOPMENT_TEAM: process.env.APPLE_TEAM_ID,
  CODE_SIGN_IDENTITY: JSON.stringify(process.env.APPLE_SIGNING_IDENTITY),
  PROVISIONING_PROFILE_SPECIFIER: JSON.stringify(process.env.APPLE_PROFILE_NAME),
});
const widget = Object.values(objects.PBXNativeTarget).find(t => t && typeof t === 'object' && String(t.name).replace(/"/g, '') === 'ZenithWidget');
if (widget) {
  assert.ok(process.env.APPLE_WIDGET_PROFILE_NAME, 'Widget distribution profile is missing');
  const widgetConfigs = objects.XCConfigurationList[widget.buildConfigurationList].buildConfigurations;
  for (const item of widgetConfigs) {
    const config = objects.XCBuildConfiguration[item.value];
    if (String(config.name).replace(/"/g, '') === 'Release') Object.assign(config.buildSettings, {
      CODE_SIGN_STYLE: 'Manual', DEVELOPMENT_TEAM: process.env.APPLE_TEAM_ID,
      CODE_SIGN_IDENTITY: JSON.stringify(process.env.APPLE_SIGNING_IDENTITY),
      PROVISIONING_PROFILE_SPECIFIER: JSON.stringify(process.env.APPLE_WIDGET_PROFILE_NAME),
    });
  }
}
if (!process.argv.includes('--check')) {
  fs.writeFileSync(file, project.writeSync().replace(/(?:explicitFileType|fileEncoding) = undefined; /g, ''));
}
console.log('Distribution signing configured for the Zenith App Release target only.');
