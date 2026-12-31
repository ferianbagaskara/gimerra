import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { example, installFileHarness, openFile, waitSaved, diskData } from './file-test-helpers.mjs';

const server = await preview({ base: '/gimerra/', preview: { host: '127.0.0.1', port: 0 } });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ ...(process.env.GIMERRA_CHROME_PATH ? { executablePath: process.env.GIMERRA_CHROME_PATH } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const errors = [];
const button = (p, name) => p.getByRole('button', { name, exact: true });
const active = p => p.evaluate(el => el === document.activeElement);
const raw = p => p.evaluate(() => localStorage.getItem('__gimerra_test_file__'));
let checks = 0;
function done(label) { checks++; console.log('PASS', label); }
async function make(width, theme, lang = 'en', supported = true, holdFont = false) {
  const c = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 900 }, colorScheme: theme, acceptDownloads: true });
  let releaseFont = () => {};
  if (holdFont) { const gate = new Promise(resolve => { releaseFont = resolve; }); await c.route('**/*.woff2', async route => { await gate; await route.continue(); }); }
  await c.addInitScript(({ lang }) => { localStorage.setItem('gimerra:lang', lang); window.__uxCsp = []; document.addEventListener('securitypolicyviolation', e => window.__uxCsp.push(e.violatedDirective)); }, { lang });
  if (supported) await installFileHarness(c); else await c.addInitScript(() => { window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; });
  const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('request', r => { if (!r.url().startsWith(url) && !r.url().startsWith('blob:')) errors.push('External request: ' + r.url()); });
  await p.goto(url, { waitUntil: 'domcontentloaded' }); await button(p, lang === 'en' ? 'Try demo' : 'Coba demo').waitFor(); return { p, c, releaseFont };
}
async function bounded(p) { assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); }
try {
  for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) for (const lang of ['en', 'id']) {
    const { p, c } = await make(width, theme, lang);
    const names = lang === 'en' ? { settings: 'Settings', demo: 'Try demo', exit: 'Exit demo', other: 'Indonesia', otherSettings: 'Pengaturan' } : { settings: 'Pengaturan', demo: 'Coba demo', exit: 'Keluar dari demo', other: 'English', otherSettings: 'Settings' };
    for (const el of await p.locator('.erra-welcome-help,.erra-welcome-privacy').all()) assert(await el.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 14));
    await button(p, names.demo).click();
    for (const el of await p.locator('[data-overview-help]').all()) assert(await el.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 14), 'Important overview qualifiers are readable');
    assert(await p.locator('[data-overview-amount]').evaluate(el => getComputedStyle(el).textOverflow !== 'ellipsis' && el.scrollWidth <= el.clientWidth + 1), 'Money is not clipped');
    const trigger = button(p, names.settings); await trigger.focus(); await trigger.press('Enter');
    const panel = p.locator('#gimerra-demo-settings'); await panel.waitFor({ state: 'visible' });
    assert(await active(trigger)); await p.keyboard.press('Tab'); assert(await active(panel.getByRole('button').first()));
    for (const el of await panel.getByRole('button').all()) { const r = await el.boundingBox(); assert(r.height >= (width < 1024 ? 44 : 40)); assert(await el.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 14)); }
    await button(panel, names.other).click(); await p.keyboard.press('Escape'); assert(await active(button(p, names.otherSettings)));
    assert.equal(await p.evaluate(() => localStorage.getItem('gimerra:lang')), lang, 'Demo does not persist language');
    await button(p, names.otherSettings).click(); await p.keyboard.press('Tab'); await p.keyboard.press('Shift+Tab'); assert(await active(button(p, names.otherSettings)));
    await p.keyboard.press('Shift+Tab'); assert(!(await panel.isVisible()), 'Leaving Settings closes without stealing focus');
    await bounded(p); assert.deepEqual(await p.evaluate(() => window.__uxCsp), []);
    await button(p, lang === 'en' ? 'Keluar dari demo' : 'Exit demo').click(); assert.equal(await p.evaluate(() => document.documentElement.lang), lang);
    await c.close(); done(`${width}px ${theme}/${lang}: readable guidance, matching demo Settings, touch sizes, native focus and isolated preferences`);
  }
  const { p, c } = await make(390, 'dark');
  const fixture = structuredClone(example); fixture.games[0].category = ['First category', 'Second category', 'Third category with a long readable name'];
  await openFile(p, fixture); const before = await raw(p);
  await button(p.locator('nav:visible'), 'Library').click(); await button(p, 'Filters & sort').click();
  assert(await p.getByRole('button', { name: /Missing details/ }).isVisible()); assert.equal(await p.getByText('Unanalyzed', { exact: true }).count(), 0);
  const row = p.locator('[data-library-game-id]').filter({ hasText: fixture.games[0].name });
  for (const tag of fixture.games[0].category) assert((await row.innerText()).includes(tag), 'All categories remain visible');
  const rating = row.getByRole('combobox', { name: `Rating: ${fixture.games[0].name}`, exact: true });
  assert.equal(await rating.locator('option[value="D — Trash"]').innerText(), 'D — Not for me');
  assert.equal(await raw(p), before, 'Viewing labels does not rewrite data');
  await rating.selectOption('D — Trash'); await waitSaved(p); assert.equal((await diskData(p)).games[0].myRating, 'D — Trash', 'Stored rating enum remains unchanged');
  await button(p, 'Add Game').click();
  const form = p.getByRole('dialog'); await form.getByRole('button', { name: /Purchase details/ }).click();
  assert.equal(await form.getByText(/Enter the amount paid|Free and unrecorded/).count(), 0, 'Obsolete price helper is absent from the full editor too');
  assert.equal(await form.locator('#game-form-price').getAttribute('aria-describedby'), null, 'No dangling helper reference');
  assert(await form.getByLabel('Bought Price', { exact: true }).isVisible(), 'Price remains labeled');
  await form.locator('button[aria-label="Cancel"]').click();
  await p.locator('header button[aria-controls="gimerra-file-actions"]').click(); await button(p, 'AI Sync (Prompt & Merge)').click();
  const dialog = p.getByRole('dialog'); const privacy = dialog.locator('[data-ai-sharing-help]'); await privacy.waitFor();
  assert.match(await privacy.innerText(), /Nothing uploads automatically/); assert.match(await privacy.innerText(), /all game names, IDs, status, ratings, priorities, tags/);
  assert(await privacy.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 14));
  assert.match(await privacy.innerText(), /custom tag lists and export IDs/);
  await button(dialog, 'Cancel').click(); await p.reload(); await button(p, 'Try demo').waitFor();
  const actions = p.locator('.erra-welcome-recovery-actions button'); assert.equal(await actions.first().innerText(), 'Download recovery JSON');
  const create = button(p, 'Create new file'); await create.scrollIntoViewIfNeeded(); const r = await create.boundingBox(); assert(r.y >= 0 && r.y + r.height <= 900, 'New file action remains scroll reachable with recovery');
  await bounded(p); assert.deepEqual(await p.evaluate(() => window.__uxCsp), []); await c.close(); done('Linked file: all tags, optional missing details, unchanged canonical rating, visible AI sharing and recovery download first');
  for (const lang of ['en', 'id']) {
    const { p, c, releaseFont } = await make(320, 'dark', lang, true, true);
    await openFile(p, example, lang);
    await p.locator('header button[aria-controls="gimerra-file-actions"]').click();
    await button(p, lang === 'en' ? 'AI Sync (Prompt & Merge)' : 'Sinkron AI (Prompt & Merge)').click();
    const privacy = p.locator('[data-ai-sharing-help]'); await privacy.waitFor();
    assert(await privacy.evaluate(el => { const r = el.getBoundingClientRect(), parent = el.parentElement.getBoundingClientRect(); return r.top >= parent.top && r.bottom <= parent.bottom; }), 'Full sharing notice is visible before initial copy actions');
    assert.match(await privacy.innerText(), lang === 'en' ? /all game names, IDs/ : /semua nama game, ID/);
    await button(p, lang === 'en' ? 'Cancel' : 'Batal').click();
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.locator('.erra-welcome-recovery').waitFor();
    for (const fontState of ['pending', 'settled']) {
      if (fontState === 'settled') { releaseFont(); await p.evaluate(() => document.fonts.ready); }
      for (const el of await p.locator('.erra-welcome-actions button').all()) { const r = await el.boundingBox(); assert(r.y >= 0 && r.y + r.height <= 640, `${lang} ${fontState}: initial Open/Create visible at 320×640; bottom=${r.y + r.height}`); assert(r.height >= 44); }
      assert(await p.locator('.erra-welcome-discard').evaluate(el => el.getBoundingClientRect().top >= document.querySelector('.erra-welcome-actions').getBoundingClientRect().bottom), 'Destructive discard follows safe file actions');
      await bounded(p);
    }
    await c.close(); done(`320×640 ${lang}: AI sharing initially visible and safe recovery/file actions above fold with pending/settled fonts`);
  }
  const unsupported = await make(320, 'light', 'en', false);
  assert(await button(unsupported.p, 'Open existing file').isDisabled()); assert(await button(unsupported.p, 'Create new file').isDisabled());
  assert.match(await unsupported.p.locator('#welcome-file-access-help').innerText(), /desktop Chrome or Edge/);
  await button(unsupported.p, 'Try demo').click(); assert(await button(unsupported.p, 'Exit demo').isVisible()); await bounded(unsupported.p); await unsupported.c.close(); done('Unsupported browser remains read-only demo/recovery with clear editing guidance');
  assert.deepEqual(errors, []); console.log(`UX refinement: ${checks} groups passed.`);
} finally { await browser.close(); await server.httpServer.close(); }
