// Lists matching iOS app metadata by default. --download saves its client plist;
// --create also registers the Zenith iOS bundle when it does not exist.
require('@next/env').loadEnvConfig(process.cwd());
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const plist = require('plist');

async function main() {
  const { FIREBASE_PROJECT_ID: project, FIREBASE_CLIENT_EMAIL: email, FIREBASE_PRIVATE_KEY: rawKey } = process.env;
  if (!project || !email || !rawKey) throw new Error('Existing Firebase server credentials are required.');
  if (!/-----BEGIN (?:RSA )?PRIVATE KEY-----/.test(rawKey)) throw new Error('The local Firebase private key is not a usable PEM key. Use the iPhone client plist from Firebase Console instead; do not paste server keys into chat.');
  const now = Math.floor(Date.now() / 1000);
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const assertion = `${encode({alg:'RS256',typ:'JWT'})}.${encode({iss:email,scope:'https://www.googleapis.com/auth/firebase',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600})}`;
  const signed = `${assertion}.${crypto.createSign('RSA-SHA256').update(assertion).sign(rawKey.replace(/\\n/g,'\n'),'base64url')}`;
  const auth = await fetch('https://oauth2.googleapis.com/token', { method:'POST', body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:signed}) });
  if (!auth.ok) throw new Error(`Firebase authentication failed (${auth.status}).`);
  const { access_token: token } = await auth.json();
  async function api(resource, method='GET', body) {
    const response = await fetch(`https://firebase.googleapis.com/v1beta1/${resource}`, {
      method, headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
      ...(body ? {body:JSON.stringify(body)} : {}),
    });
    if (!response.ok) throw new Error(`Firebase app management returned HTTP ${response.status}. No credentials were printed.`);
    return response.json();
  }
  const parent = `projects/${encodeURIComponent(project)}/iosApps`;
  let app;
  let pageToken;
  do {
    const page = await api(`${parent}${pageToken ? '?pageToken='+encodeURIComponent(pageToken) : ''}`);
    app = page.apps?.find(value => value.bundleId === 'com.zenithfitness.app');
    pageToken = page.nextPageToken;
  } while (!app && pageToken);
  if (!app && process.argv.includes('--create')) {
    let operation = await api(parent,'POST',{bundleId:'com.zenithfitness.app',displayName:'Zenith Fitness iPhone'});
    for (let attempt=0; !operation.done && attempt<30; attempt++) {
      await new Promise(resolve=>setTimeout(resolve,1000));
      operation = await api(operation.name);
    }
    if (!operation.done || operation.error) throw new Error('Firebase iOS registration did not complete successfully.');
    app = operation.response;
  }
  console.log(JSON.stringify({matchingIphoneApp:!!app,bundleId:'com.zenithfitness.app'}));
  if (app && (process.argv.includes('--download') || process.argv.includes('--create'))) {
    const config = await api(`${app.name}/config`);
    const data = Buffer.from(config.configFileContents,'base64');
    const parsed = plist.parse(data.toString('utf8'));
    if (parsed.BUNDLE_ID !== 'com.zenithfitness.app' || parsed.PROJECT_ID !== project) throw new Error('Firebase configuration belongs to another app or project.');
    const file = path.join(process.cwd(),'ios/App/App/GoogleService-Info.plist');
    fs.writeFileSync(file,data);
    console.log('Saved the matching GoogleService-Info.plist locally; it is excluded from Git.');
  }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
