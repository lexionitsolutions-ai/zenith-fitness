// Local fixture preview: no member account, database or production writes.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const esbuild = require('../node_modules/vite/node_modules/esbuild');
const postcss = require('postcss');
const tailwind = require('tailwindcss');
const { chromium } = require('../.zee-qa/node_modules/playwright');
const root = path.resolve(__dirname, '..');
const ios = process.argv.includes('--ios');
const output = path.join(root, 'output', ios ? 'ios-steps-qa' : 'steps-qa');

async function main() {
  fs.mkdirSync(output, { recursive: true });
  const bundle = await esbuild.build({
    stdin: { contents: `import React from 'react'; import {createRoot} from 'react-dom/client'; import {StepCounterCard} from './src/components/dashboard/step-counter-card'; createRoot(document.getElementById('root')).render(<main className="mx-auto max-w-2xl p-4"><StepCounterCard memberName="Rajvardhan More" /></main>);`, resolveDir: root, loader: 'tsx' },
    bundle: true, write: false, jsx: 'automatic', platform: 'browser',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [{ name: 'preview-router', setup(build) {
      build.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'router', namespace: 'fixture' }));
      if (ios) build.onResolve({ filter: /^@capacitor\/core$/ }, () => ({ path: 'capacitor', namespace: 'fixture' }));
      build.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: args.path === 'router'
        ? 'const router = {refresh(){}}; export const useRouter = () => router;'
        : `const state = {available:true,enabled:false,permitted:false,steps:8000,businessDate:'2026-11-29',lastSyncedAt:0,memberId:'00000000-0000-4000-8000-000000000001'};
           export const Capacitor = {getPlatform:()=>'ios',isPluginAvailable:()=>true};
           export const registerPlugin = () => ({async getState(){return {...state}},async start(options){if(options.requestPermission){state.enabled=true;state.permitted=true}return {...state}},async stop(){},async shareStory(){window.__stepShares=(window.__stepShares||0)+1},async saveStory(){window.__stepSaves=(window.__stepSaves||0)+1}});` }));
    } }],
  });
  const css = (await postcss([tailwind({ ...require('../tailwind.config.ts').default, content: ['./src/components/dashboard/*.{ts,tsx}'] })])
    .process(fs.readFileSync(path.join(root, 'src/app/globals.css'), 'utf8'), { from: path.join(root, 'src/app/globals.css') })).css;
  let fixture = { memberId: '00000000-0000-4000-8000-000000000001', businessDate: '2026-11-29', steps: 8000, activityPoints: 1, stepPoints: 1, streakPreserved: true, eligible: true, location: null, vacation: { active: false, location: '' } };
  const server = http.createServer(async (req, res) => {
    if (req.url === '/preview.js') { res.setHeader('Content-Type', 'text/javascript'); return res.end(bundle.outputFiles[0].text); }
    if (req.url === '/style.css') { res.setHeader('Content-Type', 'text/css'); return res.end(css); }
    if (req.url === '/api/member/steps') {
      if (req.method === 'PATCH') {
        const chunks = []; for await (const chunk of req) chunks.push(chunk);
        const change = JSON.parse(Buffer.concat(chunks).toString());
        fixture = { ...fixture, vacation: { active: change.active, location: change.active ? change.location : '' }, location: change.active ? change.location : fixture.location };
      }
      res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ success: true, data: fixture }));
    }
    res.setHeader('Content-Type', 'text/html');
    res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script src="/preview.js"></script></body></html>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.getByText('8,000', { exact: true }).first().waitFor();
    if (ios) {
      await page.getByRole('button', { name: 'Enable daily step counting' }).click();
      await page.getByText(/iPhone step tracking enabled/).waitFor();
      assert.equal(await page.getByText('Counting in the background', { exact: false }).count(), 0);
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
    await page.screenshot({ path: path.join(output, 'sunday-mobile.png'), fullPage: true });
    await page.getByRole('button', { name: 'Save or share achievement' }).click();
    const preview = page.getByRole('dialog').locator('img');
    await preview.waitFor(); await preview.evaluate(image => image.decode());
    assert.deepEqual(await preview.evaluate(image => [image.naturalWidth, image.naturalHeight]), [1080, 1920]);
    const imageBytes = await preview.evaluate(async image => Array.from(new Uint8Array(await (await fetch(image.src)).arrayBuffer())));
    fs.writeFileSync(path.join(output, 'sunday-achievement.png'), Buffer.from(imageBytes));
    if (ios) {
      await page.getByRole('button', { name: 'Save image', exact: true }).click();
      await page.getByText('Saved to Photos. Add it to your Instagram Story.').waitFor();
      await page.getByRole('button', { name: 'Share to Instagram', exact: true }).click();
      assert.deepEqual(await page.evaluate(() => [window.__stepSaves, window.__stepShares]), [1, 1]);
    }
    await page.screenshot({ path: path.join(output, 'sunday-story-dialog.png') });
    await page.getByRole('button', { name: 'Close achievement' }).click();
    await page.getByRole('switch', { name: 'Vacation mode' }).click();
    await page.getByLabel('Where are you travelling?').fill('Goa');
    await page.getByRole('button', { name: 'Start vacation mode' }).click();
    await page.getByText('Travelling to Goa', { exact: true }).waitFor();
    fixture.steps = 15555; fixture.activityPoints = 5; fixture.stepPoints = 5;
    await page.getByRole('button', { name: 'Refresh steps' }).click();
    await page.getByText('15,555', { exact: true }).first().waitFor();
    await page.getByRole('button', { name: 'Save or share achievement' }).click();
    await preview.waitFor(); await preview.evaluate(image => image.decode());
    const vacationBytes = await preview.evaluate(async image => Array.from(new Uint8Array(await (await fetch(image.src)).arrayBuffer())));
    fs.writeFileSync(path.join(output, 'vacation-achievement.png'), Buffer.from(vacationBytes));
    await page.screenshot({ path: path.join(output, 'vacation-story-dialog.png') });
    await page.getByRole('button', { name: 'Close achievement' }).click();
    await page.getByRole('switch', { name: 'Vacation mode' }).click();
    await page.getByText("Today's vacation activity: Goa. Vacation mode is now off.").waitFor();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.screenshot({ path: path.join(output, 'desktop.png'), fullPage: true });
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ passed: true, platform: ios ? 'iOS bridge fixture (not native hardware)' : 'web', checked: ['390px mobile overflow', '1080x1920 seal', 'Sunday story', 'vacation destination and toggle', 'vacation story', 'desktop layout', 'no browser errors', ...(ios ? ['enable iPhone motion bridge', 'iPhone timing and Photos copy', 'native save/share dispatch'] : [])], output }, null, 2));
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
