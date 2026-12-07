#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = { '/': 'index.html', '/index.html': 'index.html', '/corrida-plan.json': 'corrida-plan.json', '/manifest.json': 'manifest.json' };
const server = createServer(async (req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname;
  if (!files[name]) return res.writeHead(404).end();
  try { res.writeHead(200, { 'content-type': name.endsWith('.json') ? 'application/json' : 'text/html' }); res.end(await readFile(path.join(repo, files[name]))); }
  catch { res.writeHead(500).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/`;
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
  const context = await browser.newContext({ viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await context.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  await context.addInitScript(() => localStorage.setItem('wu_config', JSON.stringify({
    oneRM: { squat: 150, bench: 110, deadlift: 200 }, oneRMHistory: [], currentWeek: 5,
    cycleId: 'B3-2026-11-09:w50-browser'
  })));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  if (await page.locator('#passphrase-modal').isVisible()) await page.click('#btn-passphrase-cancel');
  assert.equal(await page.locator('#current-week').innerText(), '5');
  // schema v2 has option durations, not an actual weekly total. Rendering S5
  // must use the existing block ceiling instead of dereferencing legacy totals.
  assert.match(await page.locator('#home').innerText(), /min teto/);
  assert.doesNotMatch(await page.locator('#home').innerText(), /min meta/);
  await page.click('#session-picker .session-card[data-day="1"]');
  const selector = page.locator('#run-option-select');
  assert.equal(await selector.count(), 1);
  assert.equal(await selector.isEnabled(), true);
  assert.equal(await page.locator('#btn-start-run').isDisabled(), true);
  assert.match(await page.locator('#workout').innerText(), /A|B|C/);
  await selector.selectOption('C');
  assert.match(await page.locator('.running-card-target').innerText(), /45min/);
  assert.match(await page.locator('#run-option-detail').innerText(), /20 repetições.*20s forte controlado \/ 100s recuperação leve/s);
  assert.equal(await page.locator('#btn-start-run').isDisabled(), false);
  await selector.selectOption('A');
  assert.match(await page.locator('.running-card-target').innerText(), /42min 20s/);
  await page.locator('#btn-start-run').click();
  assert.equal(await page.locator('#run-timer-display').isVisible(), true);
  assert.match(await page.locator('#run-timer-phase').innerText(), /Aquecimento leve/);
  await page.waitForTimeout(1100);
  assert.match(await page.locator('#run-timer-value').innerText(), /^0:0[01]$/);
  assert.deepEqual(errors, []);
  console.log('PASS W50 browser: seleção neutra A/B/C, detalhes, timer em segundos e sem erro JS');
  await context.close();
} finally { if (browser) await browser.close(); await new Promise(resolve => server.close(resolve)); }
