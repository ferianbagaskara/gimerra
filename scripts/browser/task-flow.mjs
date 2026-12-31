import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { example, installFileHarness, openFile, diskData, waitSaved } from './file-test-helpers.mjs';

const server = await preview({ base: '/gimerra/', preview: { host: '127.0.0.1', port: 0 } });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ ...(process.env.GIMERRA_CHROME_PATH ? { executablePath: process.env.GIMERRA_CHROME_PATH } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const button = (p, name) => p.getByRole('button', { name, exact: true });
const nav = (p, name) => button(p.locator('nav:visible'), name).click();
const rows = p => p.locator('[data-library-game-id]');
const raw = p => p.evaluate(() => localStorage.getItem('__gimerra_test_file__'));
const active = locator => locator.evaluate(el => document.activeElement === el);
const errors = [];
let checks = 0;
const done = label => { checks++; console.log('PASS', label); };
async function make(width, theme, lang = 'en', forcedColors = 'none') {
  const c = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 900 }, colorScheme: theme, forcedColors });
  await installFileHarness(c);
  await c.addInitScript(lang => {
    localStorage.setItem('gimerra:lang', lang);
    document.addEventListener('securitypolicyviolation', e => { window.__taskCsp = e.violatedDirective; });
  }, lang);
  const p = await c.newPage();
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('request', r => { if (!r.url().startsWith(url) && !r.url().startsWith('blob:')) errors.push('External request: ' + r.url()); });
  await p.goto(url);
  return { p, c };
}
async function bounded(p) {
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No horizontal page overflow');
  assert.equal(await p.evaluate(() => window.__taskCsp), undefined, 'No CSP violation');
}
try {
  for (const width of [320, 390, 1440]) for (const theme of ['light', 'dark']) for (const lang of ['en', 'id']) {
    const { p, c } = await make(width, theme, lang);
    const en = lang === 'en';
    const names = { library: en ? 'Library' : 'Pustaka', insights: en ? 'Insights' : 'Wawasan',
      more: width >= 1024 ? (en ? 'More filters' : 'Filter lainnya') : (en ? 'Filters & sort' : 'Filter & urutkan'),
      priority: en ? 'Priority' : 'Prioritas', category: en ? 'Categories' : 'Kategori', remove: en ? 'Remove filter' : 'Hapus filter' };
    await openFile(p, example, lang);
    const before = await raw(p);
    await nav(p, names.library);
    await p.evaluate(() => document.fonts.ready);
    const initial = await p.evaluate(() => {
      const bounds = selector => document.querySelector(selector).getBoundingClientRect();
      const first = document.querySelector('[data-library-game-id]');
      const selects = [...first.querySelectorAll('select')].map(e => e.getBoundingClientRect());
      return { toolbar: bounds('main fieldset').height, title: bounds('.gimerra-game-title').top,
        status: selects[0].top, rating: selects[1].bottom, control: selects[0].height };
    });
    if (width < 1024) {
      // Baseline was toolbar 275px; card title y430; status y553; rating ends y669.
      assert(initial.toolbar <= 205 && initial.title < 365 && initial.status < 425 && initial.rating < 550);
      assert(initial.control >= 44);
      assert.equal(await p.locator('#library-sort').count(), 0, 'Optional sort collapsed on mobile');
    } else assert(await p.locator('#library-sort').isVisible());
    const search = p.getByRole('searchbox');
    await search.fill(example.games[0].name);
    await p.getByRole('combobox', { name: 'Status', exact: true }).selectOption('Playing');
    await button(p, names.more).click();
    await p.locator('#library-sort').selectOption('name');
    await p.getByLabel(names.priority, { exact: true }).selectOption('P1 — Must Play');
    await p.getByLabel(names.category, { exact: true }).selectOption('RPG');
    await button(p, names.more + ' (2)').click();
    assert.equal(await rows(p).count(), 1);
    const remove = p.getByRole('button', { name: new RegExp('^' + names.remove + ': ' + names.priority) });
    if (width < 1024) assert((await remove.boundingBox()).height >= 44);
    await remove.focus(); await remove.press('Enter');
    assert(await active(search));
    assert.equal(await rows(p).count(), 1);
    assert.equal(await p.getByRole('button', { name: new RegExp('^' + names.remove + ': ' + names.category) }).count(), 1);
    await nav(p, names.insights); await nav(p, names.library);
    assert.equal(await p.getByRole('searchbox').inputValue(), example.games[0].name);
    assert.equal(await p.getByRole('combobox', { name: 'Status', exact: true }).inputValue(), 'Playing');
    assert.equal(await rows(p).count(), 1);
    if (width < 1024) await button(p, names.more + ' (1)').click();
    assert.equal(await p.locator('#library-sort').inputValue(), 'name');
    if (width < 1024) assert.equal(await p.getByLabel(names.category, { exact: true }).inputValue(), 'RPG');
    assert.equal(await raw(p), before, 'Browsing never writes the file');
    await bounded(p);
    await c.close();
    done(`${width}px ${theme}/${lang}: compact toolbar, full-size controls, one-click filter removal, retained browsing, zero writes (${JSON.stringify(initial)})`);
  }
  {
    const { p, c } = await make(320, 'dark');
    const fixture = structuredClone(example);
    fixture.games[0].name = 'A very long imported title without truncation ' + 'X'.repeat(72);
    fixture.games[0].gameStore = 'Imported store ' + 'Long'.repeat(25);
    fixture.games[0].category = ['RPG', 'A long category ' + 'C'.repeat(60)];
    await openFile(p, fixture);
    const before = await raw(p);
    // Contextual Playing from the first KPI lands at exactly that filtered Library in one action.
    await button(p, 'Currently Playing (2)').click();
    assert.equal(await p.getByRole('combobox', { name: 'Status', exact: true }).inputValue(), 'Playing');
    assert.equal(await rows(p).count(), fixture.games.filter(g => g.backlogStatus === 'Playing').length);
    assert(await active(p.locator('main')));
    const row = p.locator('[data-library-game-id="gm_001"]');
    for (const expected of [fixture.games[0].name, fixture.games[0].gameStore, ...fixture.games[0].category]) assert((await row.innerText()).includes(expected));
    assert(await row.evaluate(el => [...el.querySelectorAll('.gimerra-game-title,.gimerra-library-value')].every(e => e.scrollWidth <= e.clientWidth + 1)));
    await nav(p, 'Overview'); await button(p, 'Review games').click();
    assert.equal(await rows(p).count(), fixture.games.filter(g => g.backlogStatus !== 'N/A — Software' && (!g.playPriority || !g.gameplayExperience || !g.category.length)).length);
    assert.equal(await raw(p), before, 'Contextual navigation never writes the file');
    const search = p.getByRole('searchbox');
    await search.fill('does not match any game');
    await button(p, 'Add Game').click();
    const form = p.getByRole('dialog');
    await form.locator('#game-form-name').fill('Rapid added game');
    await form.locator('button[type=submit]').click(); await waitSaved(p);
    assert((await diskData(p)).games.some(g => g.name === 'Rapid added game'));
    assert(await p.getByText('Game added. Active filters may hide it. Check file status.', { exact: true }).isVisible());
    assert.equal(await search.inputValue(), 'does not match any game');
    await button(p, 'Clear filters').first().click();
    assert.equal(await rows(p).filter({ hasText: 'Rapid added game' }).count(), 1);
    await search.fill('private ephemeral search');
    await p.locator('header button[aria-controls="gimerra-file-actions"]').click();
    await button(p, 'Close / Switch file').click();
    await button(p, 'Open existing file').waitFor();
    await openFile(p, await diskData(p));
    await nav(p, 'Library'); assert.equal(await p.getByRole('searchbox').inputValue(), '', 'Reopened file starts with clean browsing context');
    await bounded(p); await c.close();
    done('Contextual playing and missing-detail paths, full long values, rapid add with filtered-result notice, exact file and fresh reopen');
  }
  {
    const { p, c } = await make(1440, 'light');
    await openFile(p, example); await nav(p, 'Library');
    const sort = p.locator('#library-sort'); await sort.selectOption('priority'); await sort.focus();
    await p.setViewportSize({ width: 320, height: 640 });
    const more = button(p, 'Filters & sort'); await more.waitFor();
    assert(await active(more), 'Focused sort returns to collapsed disclosure after reflow');
    await more.press('Enter'); assert.equal(await p.locator('#library-sort').inputValue(), 'priority');
    await p.locator('#library-sort').focus(); await p.setViewportSize({ width: 1440, height: 900 });
    await button(p, 'More filters').waitFor(); assert(await active(p.locator('#library-sort')));
    await bounded(p); await c.close(); done('Keyboard sort focus and value survive responsive layout remount');
  }
  {
    const { p, c } = await make(320, 'light', 'en', 'active');
    await openFile(p, example); await nav(p, 'Library');
    const status = p.getByRole('combobox', { name: `Status: ${example.games[0].name}`, exact: true });
    await status.focus(); await p.keyboard.press('Tab'); await p.keyboard.press('Shift+Tab');
    assert(await active(status));
    const frame = await status.locator('..').evaluate(el => ({ text: el.innerText, outline: getComputedStyle(el).outlineStyle, border: getComputedStyle(el).borderTopStyle }));
    assert.match(frame.text, /Playing/); assert.equal(frame.outline, 'solid'); assert.equal(frame.border, 'solid');
    await status.selectOption('Completed'); await waitSaved(p);
    assert.equal((await diskData(p)).games[0].backlogStatus, 'Completed');
    await bounded(p); await c.close(); done('Forced-colors: complete status text, visible keyboard focus and verified inline write');
  }
  assert.deepEqual(errors, []);
  console.log(`Everyday UX task flow: ${checks} groups passed.`);
} finally { await browser.close(); await server.httpServer.close(); }
