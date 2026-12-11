// Uses new synthetic users only; no member records or functional batches are modified.
const origin = process.argv.find(value => value.startsWith('--origin='))?.slice(9) || 'http://127.0.0.1:3106';
if (!['http://127.0.0.1:3106', 'https://zenith-fitness-theta.vercel.app'].includes(origin)) throw new Error('Use the isolated local QA server or confirmed production app.');
require('@next/env').loadEnvConfig(process.cwd());
const { PrismaClient } = require('@prisma/client');
const { chromium, expect } = require('@playwright/test');
const bcrypt = require('bcryptjs');
const { randomUUID, randomInt } = require('node:crypto');
const { mkdirSync, writeFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const db = new PrismaClient();
const createdIds = [];
const checks = {};
let browser;
let lastPage;
const events = [];

async function main() {
  mkdirSync('output/functional-qa', { recursive: true });
  browser = await chromium.launch({ headless: true });
  const anonymous = await browser.newPage();
  await anonymous.goto(`${origin}/workout?mode=functional`);
  await expect(anonymous).toHaveURL(/\/login/);
  checks.loginRequired = true;
  await anonymous.close();

  for (const role of ['MEMBER', 'STAFF', 'ADMIN']) {
    const pin = randomUUID();
    const user = await db.user.create({ data: { mobileNumber: `+919${randomInt(100000000, 999999999)}`, displayName: `Functional reader QA ${role}`, pinHash: await bcrypt.hash(pin, 10), role, mustChangePassword: false } });
    createdIds.push(user.id);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    let writes = 0;
    context.on('request', request => { if (request.url().startsWith('https://functional-interface-ten.vercel.app/api/batches') && request.method() !== 'GET') writes++; });
    const login = await context.request.post(`${origin}/api/auth/login`, { data: { mobile: user.mobileNumber, pin } });
    assert.equal(login.status(), 200, `${role} synthetic login failed`);
    const page = await context.newPage();
    lastPage = page;
    page.on('pageerror', error => events.push({ error: error.message.slice(0, 300) }));
    page.on('request', request => { if (request.url().startsWith(origin+'/workout')) events.push({ method:request.method(), url:request.url() }); });
    page.on('response', response => { if (response.url().startsWith(origin+'/workout')) events.push({ status:response.status(), url:response.url() }); });
    page.setDefaultTimeout(20000);
    await page.goto(`${origin}/workout?mode=functional`);
    const member = page.frameLocator('iframe[title="Functional batches and workout player"]');
    await expect(member.getByRole('heading', { name: 'Functional batches', exact: true })).toBeVisible();
    await expect(page.getByText('Opening functional batches…')).toHaveCount(0);
    await expect(member.locator('.top-actions')).toBeHidden();
    await expect(member.locator('.bottom-nav')).toBeHidden();
    await member.getByRole('button', { name: /Basic\s+Functional Batch/ }).click();
    await expect(member.locator('#existingBatchList .exercise-item')).toHaveCount(33);
    await expect(member.locator('#existingBatchList .exercise-item').first()).toContainText('Wrist Curls | Reps: 10 | Sec/Rep: 1.5');
    await expect(member.locator('#existingBatchList .exercise-item').nth(16)).toContainText('Plank with Side Leg Raises | Reps: 10 | Sec/Rep: 2');
    await expect(member.locator('#existingBatchList .exercise-item').nth(17)).toContainText('Plank with Side Leg Raises | Reps: 10 | Sec/Rep: 1.5');
    await expect(member.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
    await expect(member.locator('#existingBatchScreen > .bottom-actions')).toBeHidden();
    const shell = page.getByRole('main', { name: 'Functional batches', exact: true });
    if (role === 'MEMBER') {
      await page.evaluate(() => {
        const frame = document.querySelector('iframe[title="Functional batches and workout player"]');
        window.dispatchEvent(new MessageEvent('message', { origin: 'https://untrusted.example', source: frame.contentWindow, data: { type: 'zenith-functional-playback', playing: true } }));
        window.dispatchEvent(new MessageEvent('message', { origin: 'https://functional-interface-ten.vercel.app', source: window, data: { type: 'zenith-functional-playback', playing: true } }));
      });
      assert.notEqual(await shell.evaluate(element => getComputedStyle(element).position), 'fixed');
      checks.spoofedFrameMessagesIgnored = true;
      await page.screenshot({ path: 'output/functional-qa/zenith-member-variations.png' });
    }
    await member.getByRole('button', { name: 'Play batch with sound', exact: true }).click();
    await expect.poll(() => shell.evaluate(element => getComputedStyle(element).position)).toBe('fixed');
    await expect(member.locator('#playerExerciseName')).toHaveText('Wrist Curls');
    const source = page.frames().find(frame => frame.url().startsWith('https://functional-interface-ten.vercel.app/?view=member'));
    assert.ok(source, 'Shared player frame exists');
    if (role === 'MEMBER') {
      await source.waitForFunction(() => { const audio = document.getElementById('bgMusic'); return audio && !audio.paused && audio.currentTime > .05; }, null, { timeout: 15000 });
      checks.realMusicPlayback = true;
      await source.waitForFunction(() => Number(document.getElementById('repCounter')?.textContent) >= 1, null, { timeout: 18000 });
      await member.locator('#pauseBtn').click();
      const count = await member.locator('#repCounter').textContent();
      await page.waitForTimeout(500);
      assert.equal(await member.locator('#repCounter').textContent(), count);
      assert.equal(await source.evaluate(() => document.getElementById('bgMusic').paused), true);
      await page.screenshot({ path: 'output/functional-qa/zenith-member-player.png' });
      await member.locator('#pauseBtn').click();
      await member.locator('button[onclick="nextExercise()"] ').click();
      await expect(member.locator('#playerExerciseName')).toHaveText('Shoulder Rotation');
      await member.locator('button[onclick="prevExercise()"] ').click();
      await expect(member.locator('#playerExerciseName')).toHaveText('Wrist Curls');
      checks.pauseResumeNextPrevious = true;
      await page.setViewportSize({ width: 844, height: 390 });
      await expect(member.locator('#pauseBtn')).toBeInViewport();
      await page.screenshot({ path: 'output/functional-qa/zenith-member-landscape.png' });
      await page.setViewportSize({ width: 390, height: 844 });
    }
    await member.locator('button[onclick="quitWorkout()"] ').click();
    await expect.poll(() => shell.evaluate(element => getComputedStyle(element).position)).not.toBe('fixed');
    await expect(member.locator('#existingBatchScreen.active')).toBeVisible();
    assert.equal(writes, 0, 'Member mode never writes batch data');
    checks[`${role.toLowerCase()}PlaybackOnly`] = true;
    if (role === 'MEMBER') {
      await page.getByRole('navigation', { name: 'Workout type', exact: true }).getByRole('link', { name: 'Weight Training', exact: true }).tap();
      await expect(page).toHaveURL(/mode=weight/, { timeout: 30000 });
      await expect(page.locator('iframe[title="Functional batches and workout player"]')).toHaveCount(0);
      checks.weightTrainingUnaffected = true;
    }
    await context.close();
  }
  writeFileSync('output/functional-qa/member-view-report.json', JSON.stringify({ origin, checks, checkedAt: new Date().toISOString() }, null, 2));
  console.log(JSON.stringify({ checks }, null, 2));
}
main().catch(async error => { console.error(error.message); console.log(JSON.stringify({checks,events})); await lastPage?.screenshot({path:'output/functional-qa/member-view-failure.png'}).catch(()=>{}); process.exitCode = 1; }).finally(async () => {
  await browser?.close();
  if (createdIds.length) await db.user.deleteMany({ where: { id: { in: createdIds } } });
  await db.$disconnect();
});
