// Diagnostic only: timings depend on hardware, load, browser, and filesystem.
// CI verifies functional behavior separately; no timing budgets or flaky gates.
import assert from 'node:assert/strict';
import os from 'node:os';
import { readFile, readdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { example, waitSaved } from '../browser/file-test-helpers.mjs';
import { installNativeFilePicker, putNativeFile, readNativeFile } from '../browser/native-file-test-helpers.mjs';

const sizes = (process.env.GIMERRA_BENCHMARK_SIZES || '100,500,1000').split(',').map(Number);
const trials = Number(process.env.GIMERRA_BENCHMARK_TRIALS || 3);
assert(sizes.every(n => Number.isInteger(n) && n > 0 && n <= 5000));
assert(Number.isInteger(trials) && trials > 0 && trials <= 10);
const status = ['Not Started', 'Playing', 'Completed', 'On Hold', 'Abandoned', 'Replay Later', 'N/A — Software'];
function fixture(n) {
  const data = structuredClone(example);
  data.datasetId = `ds_benchmark_${n}`;
  data.games = Array.from({ length: n }, (_, i) => {
    const software = i % status.length === 6;
    const blank = i % 3 === 0;
    return { ...example.games[0], id: `bench_${i}`, name: `Benchmark Game ${String(i).padStart(5, '0')}`,
      backlogStatus: status[i % status.length], myRating: software ? 'N/A — Software' : i % 2 ? 'A — Great' : 'N/A — Not Started',
      boughtPrice: i % 5 === 0 ? 0 : i * 1000.25, gameStore: example.vocabularies.stores[i % example.vocabularies.stores.length],
      playPriority: software ? 'N/A — Software' : blank ? '' : 'P2 — High',
      gameplayExperience: software || blank ? '' : example.vocabularies.experiences[i % example.vocabularies.experiences.length],
      category: software || blank ? [] : [example.vocabularies.categories[i % example.vocabularies.categories.length], 'Co-op'].filter((v, k, a) => a.indexOf(v) === k),
    };
  });
  return data;
}
const server = await preview({ base: '/gimerra/', preview: { host: '127.0.0.1', port: 0 } });
const browser = await chromium.launch({ ...(process.env.GIMERRA_CHROME_PATH ? { executablePath: process.env.GIMERRA_CHROME_PATH } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const url = server.resolvedUrls.local[0];
const errors = [];
const painted = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const timed = async action => { const started = performance.now(); await action(); return Math.round(performance.now() - started); };
const summarize = numbers => {
  const sorted = numbers.slice().sort((a,b) => a-b);
  return { median: sorted[Math.floor(sorted.length / 2)], min: sorted[0], max: sorted.at(-1) };
};
try {
  const assets = await readdir('dist/assets');
  const bundles = {};
  for (const ext of ['.js', '.css', '.woff2']) {
    const files = await Promise.all(assets.filter(n => n.endsWith(ext)).map(n => readFile(join('dist/assets', n))));
    bundles[ext] = { bytes: files.reduce((sum,b) => sum + b.length, 0), gzipBytes: files.reduce((sum,b) => sum + gzipSync(b).length, 0) };
  }
  console.log(JSON.stringify({ conditions: { node: process.version, chrome: browser.version(), platform: `${os.platform()} ${os.arch()}`, cpu: os.cpus()[0]?.model, logicalCores: os.availableParallelism(), memoryGiB: Math.round(os.totalmem() / 2 ** 30), localServer: true, trials, viewport: '1440x900, light, fresh context', file: 'actual OPFS handle; picker scripted', timings: 'wall-clock UI actions through two animation frames, not physical-disk or network timings' }, productionAssets: bundles }));
  for (const n of sizes) {
    const data = fixture(n), raw = JSON.stringify(data, null, 2) + '\n';
    const samples = [];
    const first = data.games[0].name;
    const last = data.games.at(-1).name;
    for (let trial = 0; trial < trials; trial++) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', reducedMotion: 'reduce' });
      await installNativeFilePicker(context);
      const p = await context.newPage();
      p.on('pageerror', error => errors.push(error.message));
      p.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
      p.on('request', request => { if (!request.url().startsWith(new URL(url).origin + '/')) errors.push(`Unexpected outbound request: ${request.url()}`); });
      const welcomeMs = await timed(async () => { await p.goto(url); await button(p, 'Open existing file').waitFor(); await p.evaluate(() => document.fonts.ready); await painted(p); });
      await putNativeFile(p, raw);
      const openMs = await timed(async () => { await button(p, 'Open existing file').click(); await waitSaved(p); await painted(p); });
      assert.equal(await readNativeFile(p), raw, 'Opening must not normalize the imported file bytes');
      const libraryMs = await timed(async () => { await button(p.locator('nav:visible'), 'Library').click(); await p.locator('.gimerra-game-title:visible').last().waitFor(); await painted(p); });
      assert.equal(await p.locator('.gimerra-game-title:visible').count(), n);
      const dom = await p.evaluate(() => ({ nodes: document.getElementsByTagName('*').length, renderedRows: document.querySelectorAll('.gimerra-game-title').length, viewport: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
      assert(dom.scrollWidth <= dom.viewport + 1);
      const search = p.getByRole('searchbox');
      const searchMs = await timed(async () => { await search.fill(last); await p.getByText(last, { exact: true }).filter({ visible: true }).waitFor(); await painted(p); });
      assert.equal(await p.locator('.gimerra-game-title:visible').count(), 1);
      await search.fill(first);
      const commitMs = await timed(async () => { await p.locator('.gimerra-library-select:visible').getByRole('combobox', { name: `Status: ${first}`, exact: true }).selectOption('Playing'); await waitSaved(p); await painted(p); });
      const after = JSON.parse(await readNativeFile(p));
      assert.equal(after.games.length, n); assert.equal(after.revision, data.revision + 1);
      assert.equal(after.games[0].backlogStatus, 'Playing');
      assert.deepEqual(after.games.slice(1), data.games.slice(1));
      const insightsMs = await timed(async () => { await button(p.locator('nav:visible'), 'Insights').click(); await p.getByRole('heading', { name: 'Insights', exact: true }).waitFor(); await painted(p); });
      samples.push({ welcomeMs, openMs, libraryMs, searchMs, commitMs, insightsMs, dom });
      await context.close();
    }
    const metrics = Object.fromEntries(['welcomeMs','openMs','libraryMs','searchMs','commitMs','insightsMs'].map(k => [k, summarize(samples.map(s => s[k]))]));
    console.log(JSON.stringify({ games: n, fixtureBytes: Buffer.byteLength(raw), samples, metrics }));
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); await new Promise(resolve => server.httpServer.close(resolve)); }
