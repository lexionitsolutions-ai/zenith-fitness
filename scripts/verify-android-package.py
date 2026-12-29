"""Check the actual APK/AAB, including files ignored by Git, before upload."""
import argparse
import json
import zipfile

parser = argparse.ArgumentParser()
parser.add_argument('package')
args = parser.parse_args()
with zipfile.ZipFile(args.package) as archive:
    prefix = 'base/assets/' if args.package.endswith('.aab') else 'assets/'
    required = ['capacitor.config.json', 'capacitor.plugins.json',
                'public/cordova.js', 'public/cordova_plugins.js']
    missing = [name for name in required if prefix + name not in archive.namelist()]
    if missing:
        parser.exit(1, 'FAIL: Missing packaged runtime files: ' + ', '.join(missing) + '\n')
    config = json.loads(archive.read(prefix + 'capacitor.config.json'))
    if (config.get('appId') != 'com.zenithfitness.app' or
            config.get('server', {}).get('url') != 'https://zenith-fitness-theta.vercel.app'):
        parser.exit(1, 'FAIL: Package does not target the Zenith production app.\n')
    plugins = json.loads(archive.read(prefix + 'capacitor.plugins.json'))
    if not any(p.get('pkg') == '@capacitor/push-notifications' for p in plugins):
        parser.exit(1, 'FAIL: Push Notifications plugin is missing.\n')
    print('PASS: Zenith production URL, plugin registry and web runtime files are packaged.')
