#!/usr/bin/env node
// Regressão S4/B3 no Chromium, sem serviços remotos nem perfil persistente.
// node tests/s4-b3.browser.mjs  (playwright ou playwright-core instalado)
// CHROME_PATH=/caminho/chromium S4_SHOTS=/tmp/screens node tests/s4-b3.browser.mjs
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = createServer(async (req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname;
  // Whitelist; nada fora dos assets do app precisa de rede.
  const files = { '/': 'index.html', '/index.html': 'index.html', '/corrida-plan.json': 'corrida-plan.json', '/manifest.json': 'manifest.json' };
  if (!files[name]) return res.writeHead(404).end();
  try { res.writeHead(200, { 'content-type': name.endsWith('.json') ? 'application/json' : 'text/html' }); res.end(await readFile(path.join(repo, files[name]))); }
  catch { res.writeHead(500).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
let browser;
const failures = [];
async function scenario(name, fn) {
  let ctx, page;
  try {
    ctx = await browser.newContext({ viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    await ctx.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    await ctx.addInitScript(() => {
      localStorage.setItem('wu_config', JSON.stringify({ oneRM: { squat: 150, bench: 110, deadlift: 200 }, oneRMHistory: [], currentWeek: 4, cycleId: 'B3-2026-11-09:browser-test' }));
      localStorage.setItem('wu_history', JSON.stringify([{ date: '2026-11-20', week: 3, dayNum: 2, cycleId: 'old:test', completed: true, exercises: [] }]));
    });
    page = await ctx.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base, { waitUntil: 'load' });
    // Boot abre o modal assincronamente, após o evento load.
    await page.waitForTimeout(800);
    if (await page.locator('#passphrase-modal').isVisible()) await page.click('#btn-passphrase-cancel');
    assert.equal(await page.locator('#current-week').innerText(), '4');
    await fn(page);
    assert.deepEqual(errors, [], 'erros JavaScript');
    if (process.env.S4_SHOTS) { await mkdir(process.env.S4_SHOTS, { recursive: true }); await page.screenshot({ path: path.join(process.env.S4_SHOTS, `${name}.png`), fullPage: true }); }
    console.log(`PASS ${name}`);
  } catch (e) {
    failures.push(`${name}: ${e.message}`); console.error(`FAIL ${name}: ${e.message}`);
    if (page && process.env.S4_SHOTS) {
      await mkdir(process.env.S4_SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(process.env.S4_SHOTS, `${name}-falha.png`), fullPage: true }).catch(() => {});
    }
  }
  finally { if (ctx) await ctx.close(); }
}
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
  for (const day of [1, 2, 3, 5]) {
    await scenario(`home-D${day}`, async page => {
      const card = page.locator(`#session-picker .session-card[data-day="${day}"]`);
      assert.equal(await card.count(), 1, `D${day} existe`);
      const text = await card.innerText();
      assert.doesNotMatch(text, /null\s*%|(?:^|\D)0\s*kg/i, `D${day}: ${text}`);
      assert.match(text, /3\s*[x×]\s*10/i, `D${day}: ${text}`);
      assert.match(text, /RPE\s*7\s*[–-]\s*8/i, `D${day}: ${text}`);
      const expected = {1:['102.5'], 2:['122.5'], 3:['75', '92.5'], 5:['137.5','67.5']}[day];
      for (const weight of expected) assert.ok(text.includes(`${weight}kg`), `D${day}: ${text}`);
    });
  }
  await scenario('anilhas-S4', async page => {
    await page.click('#session-picker .session-card[data-day="1"]');
    const card = page.locator('.exercise-card').first();
    assert.match(await card.innerText(), /3\s*[x×]\s*10/i);
    const planned = card.locator('#bb-scheme-0');
    const actual = card.locator('#bb-input-0');
    async function check(locator, b20, b10) {
      assert.equal(await locator.isVisible(), true, 'detalhamento visível no card');
      const text = await locator.innerText();
      assert.match(text, b20);
      assert.match(text, b10);
    }
    await check(planned, /B20\s*-\s*41,25\s*\+\s*41,25/, /B10\s*-\s*46,25\s*\+\s*46,25/);
    await check(actual, /B20\s*-\s*41,25\s*\+\s*41,25/, /B10\s*-\s*46,25\s*\+\s*46,25/);
    const input = card.locator('.ex-weight');
    await input.fill('80'); await input.dispatchEvent('change');
    await check(actual, /B20\s*-\s*30\s*\+\s*30/, /B10\s*-\s*35\s*\+\s*35/);
    await input.fill('15'); await input.dispatchEvent('change');
    await check(actual, /B20.*impossível/i, /B10\s*-\s*2,5\s*\+\s*2,5/);
    await input.fill('20'); await input.dispatchEvent('change');
    await check(actual, /B20\s*-\s*0\s*\+\s*0/, /B10\s*-\s*5\s*\+\s*5/);
    await page.reload(); await page.waitForTimeout(800);
    assert.equal(await page.locator('.ex-weight').first().inputValue(), '20');
    await check(page.locator('#bb-input-0'), /B20\s*-\s*0\s*\+\s*0/, /B10\s*-\s*5\s*\+\s*5/);
  });
  for (const [name, value] of [['vazio', null], ['carga', '80'], ['zero', '0']]) {
    await scenario(name, async page => {
      await page.click('#session-picker .session-card[data-day="1"]');
      assert.equal(await page.locator('#workout').isVisible(), true);
      const input = page.locator('.ex-weight').first();
      assert.equal(await input.inputValue(), '102.5', 'campo de carga começa com prescrição');
      const initial = await page.evaluate(() => JSON.parse(localStorage.getItem('wu_in_progress')));
      assert.equal(initial.exercises[0].actual.weight, null, 'peso vazio não vira zero ao iniciar');
      await input.fill(value === null ? '' : value); await input.dispatchEvent('change');
      await page.click('#btn-finish-workout');
      const history = await page.evaluate(() => JSON.parse(localStorage.getItem('wu_history')));
      assert.equal(history.length, 2, 'treino salvo sem apagar histórico anterior');
      const workout = history.find(w => w.cycleId === 'B3-2026-11-09:browser-test');
      assert.ok(workout?.completed, 'treino finalizado e salvo');
      assert.equal(workout.exercises[0].actual.weight, value === null ? null : Number(value));
      await page.click('#ws-ok');
      await page.click('.tab-item[data-screen="history"]');
      const text = await page.locator('#history').innerText();
      assert.doesNotMatch(text, /null\s*kg|NaN\s*kg/i);
      if (value === null) assert.match(text, /carga não registrada/i);
      else assert.match(text, new RegExp(`\\b${value}\\s*kg`, 'i'));
    });
  }
  await scenario('retomada', async page => {
    await page.click('#session-picker .session-card[data-day="1"]');
    await page.evaluate(() => {
      const w = JSON.parse(localStorage.getItem('wu_in_progress'));
      w.exercises[0].planned.weight = null;
      w.exercises[0].planned.loadInstruction = 'anterior';
      w.exercises[0].actual.weight = 77.5;
      w.exercises[0].actual.setsCompleted = 1;
      w.exercises[0].actual.completedSetIndices = [0];
      localStorage.setItem('wu_in_progress', JSON.stringify(w));
    });
    await page.reload();
    await page.waitForTimeout(800);
    const w = await page.evaluate(() => JSON.parse(localStorage.getItem('wu_in_progress')));
    assert.equal(w.exercises[0].planned.weight, 102.5);
    assert.equal(w.exercises[0].actual.weight, 77.5);
    assert.equal(w.exercises[0].actual.setsCompleted, 1);
    assert.equal(await page.locator('.ex-weight').first().inputValue(), '77.5');
  });
} finally { if (browser) await browser.close(); await new Promise(r => server.close(r)); }
if (failures.length) { console.error(`\n${failures.length} cenário(s) falharam`); process.exitCode = 1; }
else console.log('S4 B3: todos os cenários passaram.');
