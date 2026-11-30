// Attach optional client config after cap sync, retaining the native SDK reference.
const fs = require('node:fs');
const path = require('node:path');
const plist = require('plist');
const xcode = require('xcode');
const root = path.resolve(__dirname,'..');
const configFile = path.join(root,'ios/App/App/GoogleService-Info.plist');
if (!fs.existsSync(configFile)) {
  console.log('Firebase client plist is not configured. Push registration will remain unavailable; steps still work.');
  process.exit(0);
}
const config = plist.parse(fs.readFileSync(configFile,'utf8'));
if (config.BUNDLE_ID !== 'com.zenithfitness.app' || !config.GOOGLE_APP_ID || !config.API_KEY || !config.GCM_SENDER_ID) throw new Error('Invalid Zenith iPhone Firebase configuration.');
const file = path.join(root,'ios/App/App.xcodeproj/project.pbxproj');
const project = xcode.project(file); project.parseSync();
const group = project.findPBXGroupKey({path:'App'});
const target = project.getFirstTarget().uuid;
const resource = project.addFile('GoogleService-Info.plist',group,{lastKnownFileType:'text.plist.xml'});
if (resource) {
  resource.uuid=project.generateUuid();resource.target=target;
  project.addToPbxBuildFileSection(resource);project.addToPbxResourcesBuildPhase(resource);
  fs.writeFileSync(file,project.writeSync().replace(/(?:explicitFileType|fileEncoding) = undefined; /g,''));
}
console.log('Firebase iPhone client configuration is included in the native build.');
