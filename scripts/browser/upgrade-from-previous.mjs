// Optional actual-build upgrade check. The caller supplies a real pre-file-only
// production artifact (not a copy of current dist or a synthetic old UI).
// Both bundles are served at the same URL/origin; browser storage stays intact.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, extname, relative, isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { installNativeFilePicker, readNativeFile, readJournal } from './native-file-test-helpers.mjs';
import { waitSaved } from './file-test-helpers.mjs';

const previous = process.env.GIMERRA_PRE_FILE_ONLY_DIST;
if (!previous) throw new Error('Set GIMERRA_PRE_FILE_ONLY_DIST to a genuine pre-file-only production dist directory (see docs/RELIABILITY.md).');
const oldDist = resolve(previous);
const currentDist = resolve('dist');
const digest = raw => createHash('sha256').update(raw).digest('hex');
const oldHtml = await readFile(resolve(oldDist, 'index.html'));
const newHtml = await readFile(resolve(currentDist, 'index.html'));
assert.notEqual(digest(oldHtml), digest(newHtml), 'Old/current builds must actually be distinct');
const server = await preview({ base: '/gimerra/', preview: { host: '127.0.0.1', port: 0 } });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ ...(process.env.GIMERRA_CHROME_PATH ? { executablePath: process.env.GIMERRA_CHROME_PATH } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const errors = [];
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark', acceptDownloads: true, serviceWorkers: 'block' });
await installNativeFilePicker(context);
let useOld = true;
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon', '.png': 'image/png' };
await context.route(new URL(url).origin + '/**', async route => {
  if (!useOld) return route.continue();
  const pathname = decodeURIComponent(new URL(route.request().url()).pathname);
  assert(pathname.startsWith('/gimerra/'), 'Unexpected old-build path');
  const file = resolve(oldDist, pathname.slice('/gimerra/'.length) || 'index.html');
  const rel = relative(oldDist, file);
  assert(!rel.startsWith('..') && !isAbsolute(rel));
  return route.fulfill({ path: file, contentType: mime[extname(file)] || 'application/octet-stream', headers: { 'cache-control': 'no-store' } });
});
const p = await context.newPage();
p.on('pageerror', e => errors.push(e.message));
p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
p.on('request', r => { if (!r.url().startsWith(new URL(url).origin + '/') && !r.url().startsWith('blob:')) errors.push(`Unexpected external request ${r.url()}`); });
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const name = 'Created in actual previous app — 東京';
async function download(target) {
  const pending = p.waitForEvent('download');
  await target.click();
  return readFile(await (await pending).path(), 'utf8');
}
try {
  await p.goto(url);
  await button(p, 'Load example library').click();
  await p.getByRole('button', { name: /Saved in browser/ }).waitFor();
  await button(p, 'Add Game').click();
  await p.locator('#game-form-name').fill(name);
  await p.getByRole('dialog', { name: 'Add Game' }).getByRole('button', { name: 'Add Game', exact: true }).click();
  await p.waitForFunction(name => new Promise(resolve => {
    const req = indexedDB.open('gimerra-working-copy');
    req.onsuccess = () => {
      const db = req.result, tx = db.transaction('records'), get = tx.objectStore('records').get('active');
      tx.oncomplete = () => { db.close(); resolve(Boolean(get.result?.data?.games?.some(g => g.name === name))); };
    };
  }), name);
  const old = await readJournal(p);
  assert(old.active?.rawText && old.active.data.games.some(game => game.name === name));
  await p.evaluate(() => { localStorage.setItem('finerra:upgrade-test', 'keep'); localStorage.setItem('filmerra:upgrade-test', 'keep'); });
  useOld = false;
  await p.reload();
  await p.getByText('Recovery copy available', { exact: true }).waitFor();
  assert.equal(await button(p, 'Add Game').count(), 0, 'No browser-only editing after deployment upgrade');
  assert.equal(await button(p, 'Load example library').count(), 0);
  assert.equal(await button(p, 'Import JSON copy').count(), 0);
  assert.equal(await p.getByRole('button', { name: /Saved to file/ }).count(), 0);
  assert.equal((await readJournal(p)).active.rawText, old.active.rawText, 'Old raw working copy is untouched');
  const rescue = await download(button(p, 'Download recovery JSON').first());
  assert.equal(rescue, old.active.rawText);
  await button(p, 'Save recovery to new file').click(); await waitSaved(p);
  assert.equal(await readNativeFile(p, 'recovery-gimerra.json'), old.active.rawText);
  await button(p.locator('nav:visible'), 'Library').click();
  await button(p, `Edit ${name}`).waitFor();
  assert.deepEqual(await p.evaluate(() => [localStorage.getItem('finerra:upgrade-test'), localStorage.getItem('filmerra:upgrade-test')]), ['keep', 'keep']);
  assert.deepEqual(errors, []);
  console.log(`Actual prior-build upgrade PASS (HTML SHA256 ${digest(oldHtml)} → ${digest(newHtml)}); exact raw recovery, native save-as, no browser-only entry and sibling isolation.`);
} finally {
  await context.close(); await browser.close(); await new Promise(resolve => server.httpServer.close(resolve));
}
