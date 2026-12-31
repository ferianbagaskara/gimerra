import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { example, waitSaved } from './file-test-helpers.mjs';
import { reopenNativeRecovery, installNativeFilePicker, putNativeFile, readNativeFile, readJournal as journal } from './native-file-test-helpers.mjs';

// Two isolated browser storage contexts, independent real OPFS handles, and an
// explicit byte transfer represent a sequential device handoff. Copying newer
// bytes into a stale context represents a cloud-folder update ALREADY visible
// locally. This cannot establish cross-device locking or provider sync behavior.
const server = await preview({ base: '/gimerra/', preview: { host: '127.0.0.1', port: 0 } });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ ...(process.env.GIMERRA_CHROME_PATH ? { executablePath: process.env.GIMERRA_CHROME_PATH } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const errors = [], contexts = [];
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const status = p => p.getByRole('button', { name: /Saved to file/ });
const dialog = p => p.getByRole('dialog', { name: 'AI Sync (Prompt & Merge)' });
const library = p => button(p.locator('nav:visible'), 'Library').click();
const field = (p, label, name) => p.locator('.gimerra-library-select:visible').getByRole('combobox', { name: `${label}: ${name}`, exact: true });
const first = 'Café 東京 — Portable Game';
const second = 'Another portable game';
const data = structuredClone(example);
data.games[0] = { ...data.games[0], name: first, boughtPrice: 12.34567, gameStore: 'Local 店' };
data.games[1] = { ...data.games[1], name: second };
data.vocabularies.stores.push('Local 店');
const initial = JSON.stringify(data, null, 2) + '\n';
async function makeProfile(viewport, colorScheme) {
  const context = await browser.newContext({ viewport, colorScheme, acceptDownloads: true, reducedMotion: 'reduce' });
  contexts.push(context);
  await installNativeFilePicker(context);
  const p = await context.newPage();
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('request', r => { if (!r.url().startsWith(new URL(url).origin + '/') && !r.url().startsWith('blob:')) errors.push(`Unexpected outbound request ${r.url()}`); });
  await p.goto(url);
  await button(p, 'Open existing file').waitFor();
  return p;
}
async function open(p) { await button(p, 'Open existing file').click(); await waitSaved(p); }
async function download(p, target) {
  const pending = p.waitForEvent('download');
  await target.click();
  return readFile(await (await pending).path(), 'utf8');
}
async function backup(p) {
  await status(p).click();
  return download(p, p.getByRole('button', { name: 'Download backup JSON', exact: true }));
}
async function exportAi(p) {
  await button(p.locator('nav:visible'), 'Overview').click();
  await button(p, 'Sync JSON').click();
  await dialog(p).getByText(/Pending export saved in this browser/).waitFor();
  return download(p, button(dialog(p), 'Download JSON'));
}
const closeAi = p => button(dialog(p), 'Cancel').click();
async function assertConflict(p, externalRaw, targetRating, game = first) {
  await field(p, 'Rating', game).selectOption(targetRating);
  const conflict = p.getByRole('alert').filter({ hasText: 'External file conflict detected' });
  await conflict.waitFor();
  assert.equal(await readNativeFile(p), externalRaw, 'Stale save must not alter newer external bytes');
  assert.equal(await status(p).count(), 0);
  assert(await field(p, 'Status', game).isDisabled(), 'Unsaved conflict prevents further mutation');
  const rescue = await download(p, button(conflict, 'Download recovery JSON'));
  assert.equal((JSON.parse(rescue).games.find(g => g.name === game)).myRating, targetRating);
  assert.equal(rescue, (await journal(p)).active.rawText, 'Explicit rescue recovers the exact proposed candidate');
  assert.equal(await status(p).count(), 0, 'Download must never claim file saved');
  return rescue;
}
try {
  const a = await makeProfile({ width: 1440, height: 900 }, 'light');
  await putNativeFile(a, initial);
  await open(a);
  assert.equal(await readNativeFile(a), initial, 'Open must preserve exact source bytes');
  await library(a);
  await field(a, 'Status', first).selectOption('Completed'); await waitSaved(a);
  const aSaved = await readNativeFile(a), aData = JSON.parse(aSaved);
  assert.equal(aData.revision, data.revision + 1); assert.equal(aData.games[0].backlogStatus, 'Completed');
  assert.equal(aData.games[0].boughtPrice, 12.34567);
  assert.deepEqual(aData.games.slice(1), data.games.slice(1));
  assert.deepEqual(aData.vocabularies, data.vocabularies);
  const aBackup = await backup(a);
  assert.equal(aBackup, aSaved, 'Actual backup download matches verified file bytes');
  const aiA = JSON.parse(await exportAi(a));
  await closeAi(a);

  const b = await makeProfile({ width: 390, height: 844 }, 'dark');
  assert.equal((await journal(b)).active, undefined, 'Second browser has isolated recovery journal');
  await putNativeFile(b, aBackup); await open(b); await library(b);
  assert.equal(await readNativeFile(b), aSaved, 'Byte-only transfer opens without a rewrite');
  assert.equal(await field(b, 'Status', first).inputValue(), 'Completed');
  assert.equal(await field(b, 'Store', first).inputValue(), 'Local 店');
  assert.equal((await journal(b)).active.data.games[0].boughtPrice, 12.34567);
  assert.equal(await b.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.equal((await journal(b))['ai-sync-pending'], undefined, 'Library JSON is not an AI export ticket');
  const aiB = JSON.parse(await exportAi(b));
  assert.notEqual(aiA.aiSync.exportId, aiB.aiSync.exportId, 'Only same-browser pending metadata resumes an export');
  aiA.games.find(g => g.playPriority === '').playPriority = 'P1 — Must Play';
  await dialog(b).getByRole('tab', { name: /Import & Review/ }).click();
  await dialog(b).locator('#ai-sync-json-input').fill(JSON.stringify(aiA));
  await button(dialog(b), 'Analyze JSON').click();
  await dialog(b).getByRole('alert').filter({ hasText: /This response belongs to a different export/ }).waitFor();
  assert.equal(await readNativeFile(b), aSaved);
  await closeAi(b);
  assert.equal((await journal(a))['ai-sync-pending'].session.exportId, aiA.aiSync.exportId, 'Second browser does not alter first ticket');
  await library(b);
  await field(b, 'Store', second).selectOption('GOG'); await waitSaved(b);
  const bSaved = await readNativeFile(b), bData = JSON.parse(bSaved);
  assert.equal(bData.revision, aData.revision + 1);
  assert.equal(bData.datasetId, aData.datasetId);
  assert.equal(bData.games[1].gameStore, 'GOG'); assert.deepEqual(bData.games[0], aData.games[0]);
  const bBackup = await backup(b);
  assert.equal(bBackup, bSaved);
  console.log('PASS native file bytes and downloaded backup transfer A→B, mobile edit, exact stable fields, independent AI export identity');

  // A is still connected to its stale snapshot; the other device's bytes now
  // arrive via the filesystem. Attempting an edit may rescue, never clobber.
  await putNativeFile(a, bBackup); await library(a);
  const rescueA = await assertConflict(a, bSaved, 'C — Bad');
  assert.equal(JSON.parse(rescueA).games[1].gameStore, aData.games[1].gameStore);
  assert.equal(await readNativeFile(b), bSaved, 'Remote profile remains untouched');
  console.log('PASS newer revision visible locally blocks stale independent-profile save and leaves explicit candidate recovery');

  // Same-revision edits are not safe either: raw comparison must reject even
  // when a revision alone cannot distinguish the external change.
  const sameRevision = structuredClone(bData);
  sameRevision.games[1].name = 'Externally edited, same revision';
  const sameRaw = JSON.stringify(sameRevision, null, 2) + '\n';
  await putNativeFile(b, sameRaw);
  await assertConflict(b, sameRaw, 'B — Good');
  console.log('PASS same-revision changed native bytes reject stale save without overwrite');

  // An unsupported browser can still recover exact bytes but never edit or
  // claim that a download synced the real file. Re-enable the scripted picker
  // only to demonstrate explicit Save Recovery to a DIFFERENT native file.
  await a.evaluate(() => sessionStorage.setItem('__test_no_file_picker__', '1'));
  await a.reload(); await a.getByText('Recovery copy available', { exact: true }).waitFor();
  for (const name of ['Open existing file', 'Create new file', 'Try demo']) assert.equal(await button(a,name).count(),0,'Rescue is separate from normal welcome');
  assert(await button(a,'Save recovery to new file').isDisabled());
  assert.equal(await button(a, 'Add Game').count(), 0);
  assert.equal(await status(a).count(), 0);
  const unsupportedRecovery = await download(a, button(a, 'Download recovery JSON').first());
  assert.equal(unsupportedRecovery, rescueA);
  assert.equal(await readNativeFile(a), bSaved);
  await a.evaluate(() => sessionStorage.removeItem('__test_no_file_picker__'));
  await a.reload(); await a.getByText('Recovery copy available', { exact: true }).waitFor();
  await button(a, 'Save recovery to new file').click(); await reopenNativeRecovery(a);
  assert.equal(await readNativeFile(a, 'recovery-gimerra.json'), rescueA);
  assert.equal(await readNativeFile(a), bSaved, 'Recovery save-as never overwrites newer source');
  console.log('PASS unsupported-browser recovery-only mode and supported explicit save-as preserve exact original and rescue bytes');

  assert.deepEqual(errors, []);
  console.log('File portability: 4 scenario groups passed (actual OPFS stream, separate Chromium contexts, no OS/cloud/device claims).');
} finally {
  await Promise.all(contexts.map(c => c.close()));
  await browser.close(); await new Promise(resolve => server.httpServer.close(resolve));
}
