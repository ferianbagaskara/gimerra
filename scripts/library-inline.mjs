import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { installFileHarness, openFile, waitSaved, diskData, example } from './file-test-helpers.mjs';

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ ...(process.env.GIMERRA_CHROME_PATH ? { executablePath: process.env.GIMERRA_CHROME_PATH } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const errors = [];
let checks = 0;
const done = name => { checks++; console.log('PASS', name); };
const button = (p, name) => p.getByRole('button', { name, exact: true });
const visible = p => p.locator('main section:visible table, main article:visible');
const control = (p, field, name = 'Inline test') => visible(p).getByRole('combobox', { name: `${field}: ${name}`, exact: true });
const priceButton = p => visible(p).getByRole('button', { name: 'Price: Inline test', exact: true });
const priceInput = p => visible(p).getByRole('textbox', { name: 'Price: Inline test', exact: true });
const raw = p => p.evaluate(() => localStorage.getItem('__gimerra_test_file__'));
const fixture = () => ({ ...structuredClone(example), games: [{ ...example.games[0], id: 'g_inline', name: 'Inline test', backlogStatus: 'Not Started', myRating: 'N/A — Not Started', boughtPrice: 12.34567, gameStore: 'Custom Store', playPriority: 'P1 — Must Play', gameplayExperience: 'Story', category: ['Action'] }] });
async function makePage(width = 1440, theme = 'light', initial = fixture(), open = true) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true });
  await installFileHarness(context, initial);
  await context.addInitScript(theme => { localStorage.setItem('gimerra:theme', theme); }, theme);
  const p = await context.newPage(); p.on('pageerror', e => errors.push(e.message));
  await p.goto(url); await button(p, 'Open existing file').waitFor();
  if (open) { await openFile(p); await button(p.locator('nav:visible'), 'Library').click(); }
  return { context, p };
}
try {
  // Exact file bytes / only intended field + existing timestamp/revision stamping change.
  {
    const { context, p } = await makePage();
    for (const [field, value, key] of [['Status', 'Playing', 'backlogStatus'], ['Rating', 'A — Great', 'myRating'], ['Store', 'Steam', 'gameStore']]) {
      const before = await diskData(p); await control(p, field).focus(); await control(p, field).selectOption(value); await waitSaved(p);
      const after = await diskData(p); assert.equal(after.games[0][key], value); assert.equal(after.revision, before.revision + 1);
      for (const prop of Object.keys(before.games[0]).filter(k => ![key, 'updatedAt'].includes(k))) assert.deepEqual(after.games[0][prop], before.games[0][prop]);
      assert.equal(await p.getByRole('dialog').count(), 0);
      assert(await control(p, field).evaluate(el => el === document.activeElement), 'Keyboard focus retained after verified save');
    }
    const before = await raw(p); await priceButton(p).click(); await priceInput(p).press('Enter'); assert.equal(await raw(p), before, 'Untouched higher precision price no-op');
    await priceButton(p).click(); await priceInput(p).fill(''); await priceInput(p).fill('12,35'); await priceInput(p).press('Enter'); await waitSaved(p); assert.equal((await diskData(p)).games[0].boughtPrice, 12.35, 'Explicitly edited price uses the full-form two-decimal semantics');
    await priceButton(p).click(); await priceInput(p).fill('1.234,50'); await priceInput(p).press('Enter'); await waitSaved(p); assert.equal((await diskData(p)).games[0].boughtPrice, 1234.5);
    await control(p, 'Status').selectOption('N/A — Software'); await p.getByRole('dialog', { name: 'Edit Game' }).waitFor();
    assert.equal((await diskData(p)).games[0].backlogStatus, 'Playing', 'Destructive Software conversion requires explicit full editor');
    await button(p.getByRole('dialog'), 'Cancel').last().click();
    assert.equal(await button(visible(p), 'Edit Inline test').innerText(), 'Edit');
    await context.close(); done('Inline selects and price commit exact field through verified file, Software review, common Edit action');
  }
  {
    const { context, p } = await makePage(); const before = await raw(p);
    await priceButton(p).click(); await priceInput(p).fill('-12'); await priceInput(p).press('Enter'); await p.getByRole('alert').filter({ hasText: 'non-negative' }).waitFor(); assert.equal(await raw(p), before);
    await button(p.locator('nav:visible'), 'Overview').click(); assert.equal(await priceInput(p).inputValue(), '-12', 'Navigation preserves uncommitted input');
    await button(p, 'Settings').click(); assert.equal(await priceInput(p).inputValue(), '-12');
    await priceInput(p).press('Escape'); assert.equal(await priceInput(p).count(), 0); assert.equal(await raw(p), before);
    await priceButton(p).click(); await priceInput(p).fill('88'); await p.setViewportSize({ width: 390, height: 844 });
    await p.getByRole('status').getByRole('button', { name: 'Cancel', exact: true }).click(); assert.equal(await raw(p), before, 'Resize retains reachable cancellation without a hidden locked draft');
    await p.waitForFunction(() => document.activeElement?.getAttribute('type') === 'search');
    await priceButton(p).click(); await priceInput(p).fill('99');
    await button(p, 'Hide prices').click(); assert.equal(await raw(p), before, 'Privacy immediately cancels unsaved price without mutation'); assert.equal(await priceButton(p).count(), 0); assert.equal(await priceInput(p).count(), 0); assert.equal(await p.locator('main').getByText(/12\.34567|12,35/).count(), 0);
    await context.close(); done('Invalid/no-op/cancel/resize price bytes untouched; navigation guards and masked prices');
  }
  {
    const { context, p } = await makePage(); await p.getByRole('combobox', { name: 'Status', exact: true }).selectOption('Not Started');
    await control(p, 'Status').focus(); await control(p, 'Status').selectOption('Playing'); await waitSaved(p);
    assert.equal(await p.evaluate(() => document.activeElement?.getAttribute('type')), 'search');
    await button(p, 'Clear filters').first().click(); await control(p, 'Rating').focus(); await p.keyboard.press('Home'); await p.keyboard.press('Enter'); await waitSaved(p);
    assert.equal((await diskData(p)).games[0].myRating, 'S — Best');
    await context.close(); done('Filtered row disappearance restores search focus; native keyboard rating selection');
  }
  {
    const { context, p } = await makePage(); const before = await diskData(p);
    await p.evaluate(() => window.__fileTest.holdClose = true); await control(p, 'Status').selectOption('Playing');
    await p.waitForFunction(() => typeof window.__fileTest.releaseClose === 'function');
    for (const field of ['Status', 'Rating', 'Store']) assert(await control(p, field).isDisabled());
    assert(await priceButton(p).isDisabled()); assert(await button(visible(p), 'Edit Inline test').isDisabled());
    assert.deepEqual(await diskData(p), before); assert.equal(await p.getByRole('button', { name: /Saved to file/ }).count(), 0);
    // Even synthetic duplicate dispatch must not write a second mutation.
    await control(p, 'Rating').dispatchEvent('change');
    await p.evaluate(() => window.__fileTest.releaseClose()); await waitSaved(p);
    assert.equal((await diskData(p)).revision, before.revision + 1);
    await context.close(); done('Pending real commit disables every inline action and cannot report success or duplicate edits');
  }
  for (const fault of ['permission', 'failWrite', 'failClose', 'corruptClose']) {
    const { context, p } = await makePage(); const before = await raw(p);
    await p.evaluate(fault => { window.__fileTest[fault] = fault === 'permission' ? 'denied' : true; }, fault);
    await control(p, 'Rating').selectOption('B — Good');
    await p.getByText(fault === 'permission' ? /Disk write permission required/i : fault === 'corruptClose' ? /Disk write verification failed/ : /Synthetic .* failure/).first().waitFor({timeout: 5000}).catch(async error => { console.error(await p.locator('body').innerText()); throw error; });
    assert.equal(await p.getByRole('button', { name: /Saved to file/ }).count(), 0); assert(await control(p, 'Status').isDisabled());
    if (fault !== 'corruptClose') assert.equal(await raw(p), before);
    await p.reload(); await p.getByText('Recovery copy available', { exact: true }).waitFor();
    const download = p.waitForEvent('download'); await button(p, 'Download recovery JSON').first().click();
    assert.equal(JSON.parse(await readFile(await (await download).path(), 'utf8')).games[0].myRating, 'B — Good');
    await context.close(); done(`${fault}: no false success, original/rescue bytes retained, further editing blocked`);
  }
  for (const width of [320, 390, 768, 1440]) for (const theme of ['light', 'dark']) {
    const { context, p } = await makePage(width, theme);
    await control(p, 'Status').selectOption('Completed'); await waitSaved(p);
    await priceButton(p).click(); await priceInput(p).fill('59.99'); await priceInput(p).press('Enter'); await waitSaved(p);
    assert.equal((await diskData(p)).games[0].boughtPrice, 59.99);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    const size = await control(p, 'Status').boundingBox(); assert(size.height >= (width < 1024 ? 44 : 32));
    assert.equal(await control(p, 'Status').evaluate(el => getComputedStyle(el).cursor), 'pointer');
    await context.close(); done(`${width}px ${theme}: editing, no page overflow, touch/control size`);
  }
  {
    const data = fixture(); data.games[0] = { ...data.games[0], backlogStatus: 'N/A — Software', myRating: 'N/A — Software', playPriority: 'N/A — Software', gameplayExperience: '', category: [] };
    const { context, p } = await makePage(390, 'light', data); assert(await control(p, 'Rating').isDisabled());
    await control(p, 'Status').selectOption('Playing'); await p.getByRole('dialog', { name: 'Edit Game' }).waitFor();
    assert.equal((await diskData(p)).games[0].backlogStatus, 'N/A — Software'); await context.close(); done('Software remains invariant until full editor confirmation');
  }
  // Exercise the actual file stream API as well as the failure-injection harness.
  {
    const { context, p } = await makePage(1440, 'light', fixture(), false);
    await p.evaluate(async initial => {
      const directory = await navigator.storage.getDirectory();
      const handle = await directory.getFileHandle('native-inline.json', { create: true });
      const writer = await handle.createWritable(); await writer.write(JSON.stringify(initial)); await writer.close();
      window.__nativeFile = handle;
      window.showOpenFilePicker = async () => [handle];
    }, fixture());
    await openFile(p); await button(p.locator('nav:visible'), 'Library').click();
    await control(p, 'Status').selectOption('Playing'); await waitSaved(p);
    await priceButton(p).click(); await priceInput(p).fill('42,75'); await priceInput(p).press('Enter'); await waitSaved(p);
    const native = await p.evaluate(async () => JSON.parse(await (await window.__nativeFile.getFile()).text()));
    assert.equal(native.games[0].backlogStatus, 'Playing'); assert.equal(native.games[0].boughtPrice, 42.75);
    assert.equal(native.revision, fixture().revision + 2);
    await context.close(); done('Native OPFS FileSystemFileHandle commit/readback verifies exact inline values (OS picker not exercised)');
  }
  {
    const { context, p } = await makePage();
    const external = fixture(); external.revision += 7; external.games[0].name = 'Newer external edit';
    const externalRaw = JSON.stringify(external);
    await p.evaluate(raw => localStorage.setItem('__gimerra_test_file__', raw), externalRaw);
    await control(p, 'Status').selectOption('Playing');
    await p.getByText(/changed outside|modified outside/i).first().waitFor();
    assert.equal(await raw(p), externalRaw); assert(await control(p, 'Status').isDisabled());
    assert.equal(await p.getByRole('button', { name: /Saved to file/ }).count(), 0);
    await context.close(); done('External-file conflict retains external bytes and blocks further inline mutation');
  }
  {
    const { context, p } = await makePage(390);
    await button(p, 'Settings').click(); await button(p, 'Indonesia').click(); await p.keyboard.press('Escape');
    await control(p, 'Status').selectOption('Playing'); await waitSaved(p);
    await control(p, 'Toko').selectOption('Steam'); await waitSaved(p);
    await visible(p).getByRole('button', { name: 'Harga: Inline test', exact: true }).click();
    await visible(p).getByRole('textbox', { name: 'Harga: Inline test', exact: true }).fill('23,50');
    await visible(p).getByRole('button', { name: 'Simpan', exact: true }).click(); await waitSaved(p);
    assert.equal((await diskData(p)).games[0].boughtPrice, 23.5);
    await context.close(); done('Indonesian mobile controls and explicit price Save use canonical stored values');
  }
  {
    const { context, p } = await makePage(390, 'light', fixture(), false); const before = await raw(p);
    await button(p, 'Try demo').click(); await button(p.locator('nav:visible'), 'Library').click();
    assert.equal(await visible(p).getByRole('combobox').count(), 0); assert.equal(await visible(p).getByRole('textbox').count(), 0);
    assert.equal(await visible(p).getByRole('button', { name: /^Edit |^Price:/ }).count(), 0); assert.equal(await raw(p), before);
    await context.close(); done('Demo contains no inline editing controls or file mutation');
  }
  assert.deepEqual(errors, []); console.log(`Library inline: ${checks} scenario groups passed; zero page errors.`);
} finally { await browser.close(); await new Promise(resolve => server.httpServer.close(resolve)); }
