import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { installFileHarness, openFile, waitSaved, diskData, example } from './file-test-helpers.mjs';

const server = await preview({ base: '/gimerra/', preview: { host: '127.0.0.1', port: 0 } });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ ...(process.env.GIMERRA_CHROME_PATH ? { executablePath: process.env.GIMERRA_CHROME_PATH } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const errors = [];
let passed = 0;
const done = label => { passed++; console.log('PASS', label); };
const button = (p, name) => p.getByRole('button', { name, exact: true });
const name = 'Very Long Game Title With Many Words and ' + 'UnbrokenName'.repeat(5);
const store = 'Very Long Imported Store and Subscription Platform ' + 'UnbrokenStore'.repeat(7);
const data = () => ({ ...structuredClone(example), games: [{ ...example.games[0], id: 'erra_long', name, backlogStatus: 'Abandoned', myRating: 'N/A — Not Started', boughtPrice: 987654321.99, gameStore: store, gameplayExperience: 'Adventure ' + 'UnbrokenExperience'.repeat(5), category: ['Action', 'Role Playing', 'UnbrokenCategory'.repeat(5), 'Strategy'] }, { ...example.games[1], id: 'erra_normal', name: 'Normal game', backlogStatus: 'Abandoned', myRating: 'A — Great', gameStore: 'Steam' }] });
const library = (p, lang = 'en') => button(p.locator('nav:visible'), lang === 'id' ? 'Pustaka' : 'Library').click();
const control = (p, label, gameName = name) => p.locator('.gimerra-library-select:visible').getByRole('combobox', { name: `${label}: ${gameName}`, exact: true });
async function page(options = {}) {
  const { width = 1440, height = 900, os = 'light', preference, lang = 'en', touch = false, initial = data(), defaultFontSize } = options;
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: os, hasTouch: touch, acceptDownloads: true, reducedMotion: 'reduce' });
  await installFileHarness(context, initial);
  await context.addInitScript(({ preference, lang }) => {
    if (!sessionStorage.getItem('erra:test-seeded')) {
      if (preference !== undefined) localStorage.setItem('gimerra:theme', preference);
      localStorage.setItem('gimerra:lang', lang);
      sessionStorage.setItem('erra:test-seeded', '1');
    }
    window.__erraThemeHistory = [];
    new MutationObserver(() => {
      const theme = document.documentElement?.getAttribute('data-theme');
      if (theme && window.__erraThemeHistory.at(-1) !== theme) window.__erraThemeHistory.push(theme);
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-theme'] });
    window.__erraCsp = [];
    document.addEventListener('securitypolicyviolation', e => window.__erraCsp.push(e.violatedDirective));
  }, { preference, lang });
  const p = await context.newPage();
  if (defaultFontSize !== undefined) {
    // Actual renderer default font setting (not author styling or a mocked MQ).
    const session = await context.newCDPSession(p);
    await session.send('Page.setFontSizes', { fontSizes: { standard: defaultFontSize, fixed: defaultFontSize } });
  }
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('request', r => { if (!r.url().startsWith(new URL(url).origin + '/')) errors.push(`Unexpected outbound request ${r.url()}`); });
  await p.goto(url);
  await button(p, lang === 'id' ? 'Buka file yang ada' : 'Open existing file').waitFor();
  await p.evaluate(() => document.fonts.ready);
  return { p, context };
}
const expectTheme = async (p, theme) => {
  await p.waitForFunction(theme => document.documentElement.dataset.theme === theme && getComputedStyle(document.body).backgroundColor === (theme === 'dark' ? 'rgb(15, 17, 21)' : 'rgb(246, 247, 249)'), theme);
  const metrics = await p.evaluate(() => ({
    brand: document.documentElement.dataset.brand,
    scheme: getComputedStyle(document.documentElement).colorScheme,
    canvas: getComputedStyle(document.body).backgroundColor,
    ink: getComputedStyle(document.body).color,
    family: getComputedStyle(document.body).fontFamily,
    legacyDark: document.documentElement.classList.contains('dark'),
    history: window.__erraThemeHistory,
  }));
  assert.equal(metrics.brand, 'gimerra'); assert.equal(metrics.scheme, theme);
  assert.equal(metrics.canvas, theme === 'dark' ? 'rgb(15, 17, 21)' : 'rgb(246, 247, 249)');
  assert.equal(metrics.ink, theme === 'dark' ? 'rgb(243, 244, 246)' : 'rgb(17, 17, 17)');
  assert(metrics.family.includes('Plus Jakarta Sans'));
  assert.equal(metrics.legacyDark, theme === 'dark');
  return metrics;
};
async function assertBounded(p) {
  const m = await p.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth, csp: window.__erraCsp }));
  assert(m.scroll <= m.width + 1, `Page overflow ${m.scroll} > ${m.width}`); assert.deepEqual(m.csp, []);
}
async function assertShell(p, width, theme) {
  const m = await p.evaluate(() => {
    const main = document.querySelector('main'), header = document.querySelector('header');
    const nav = [...document.querySelectorAll('nav')].find(n => n.getBoundingClientRect().width > 0);
    const active = nav.querySelector('[aria-current="page"]');
    const cta = document.querySelector('header button[aria-label="Add Game"], header button[aria-label="Tambah"]');
    const kpi = main.querySelector('section.grid > div');
    const rect = el => el.getBoundingClientRect();
    return {main: rect(main).width, header: rect(header).height, gutter: getComputedStyle(main).paddingLeft,
      nav: rect(nav).height, center: rect(nav).left + rect(nav).width / 2, active: getComputedStyle(active).backgroundColor, activeInk: getComputedStyle(active).color,
      currentCount: nav.querySelectorAll('[aria-current="page"]').length, labels: [...nav.querySelectorAll('button span')].map(x => ({font: getComputedStyle(x).fontSize, scroll: x.scrollWidth, client: x.clientWidth})),
      cta: cta && getComputedStyle(cta).backgroundColor, ctaInk: cta && getComputedStyle(cta).color,
      kpi: { radius: getComputedStyle(kpi).borderTopLeftRadius, padding: getComputedStyle(kpi).paddingTop, height: rect(kpi).height },
      headerLeft: rect(header.firstElementChild).width, headerRight: rect(header.lastElementChild).width, navWidth: rect(nav).width, fit: rect(nav).left >= rect(header.firstElementChild).right && rect(nav).right <= rect(header.lastElementChild).left, token: getComputedStyle(document.documentElement).getPropertyValue('--erra-layout-max-width').trim()};
  });
  assert.equal(m.token, '1200px'); assert.equal(m.main, Math.min(width, 1200));
  assert.equal(m.header, width >= 1024 ? 82 : 76); assert.equal(m.gutter, width >= 1024 ? '24px' : '16px');
  assert.equal(m.nav, width >= 1024 ? 50 : 62); assert(Math.abs(m.center - width / 2) <= 2, JSON.stringify(m));
  assert.equal(m.active, theme === 'dark' ? 'rgb(243, 244, 246)' : 'rgb(31, 41, 55)');
  assert.equal(m.activeInk, theme === 'dark' ? 'rgb(17, 17, 17)' : 'rgb(255, 255, 255)');
  assert.equal(m.currentCount, 1);
  if (width >= 1024) assert(m.fit, JSON.stringify(m));
  assert(m.labels.every(x => x.font === '12px' && x.scroll <= x.client + 1));
  assert.equal(m.cta, 'rgb(255, 138, 76)'); assert.equal(m.ctaInk, 'rgb(17, 17, 17)');
  assert.equal(m.kpi.radius, width >= 768 ? '24px' : '16px'); assert.equal(m.kpi.padding, width >= 768 ? '20px' : '16px');
  if (width >= 1024) assert(m.kpi.height >= 156);
}
// Verify every selected value is exactly represented by visible wrapping text and that
// its real text ranges and dropdown arrow fit the control (not just the outer box).
async function assertLabels(p, width, touch = false) {
  const metrics = await p.locator('.gimerra-library-select:visible').evaluateAll(nodes => nodes.map(wrapper => {
    const select = wrapper.querySelector('select'), label = wrapper.querySelector('.gimerra-library-value'), arrow = wrapper.querySelector('.gimerra-library-chevron');
    const wr = wrapper.getBoundingClientRect(), sr = select.getBoundingClientRect(), lr = label.getBoundingClientRect(), ar = arrow.getBoundingClientRect();
    const range = document.createRange(); range.selectNodeContents(label);
    return { selected: select.selectedOptions[0].textContent, displayed: label.textContent, fontSize: getComputedStyle(label).fontSize,
      owner: Math.abs(wr.width - sr.width) <= 2 && Math.abs(wr.height - sr.height) <= 2,
      arrow: ar.width === 14 && ar.height === 14 && ar.left >= lr.right + 6 && ar.right <= wr.right - 6,
      textFits: [...range.getClientRects()].every(r => r.left >= lr.left - 1 && r.right <= lr.right + 1 && r.top >= lr.top - 1 && r.bottom <= lr.bottom + 1),
      inside: lr.left >= wr.left && lr.right <= wr.right && lr.top >= wr.top && lr.bottom <= wr.bottom,
      height: wr.height, nativeHeight: sr.height, cursor: getComputedStyle(select).cursor, border: getComputedStyle(wrapper).borderColor,
      active: !select.disabled, ariaHidden: label.getAttribute('aria-hidden') === 'true' && arrow.getAttribute('aria-hidden') === 'true'};
  }));
  assert.equal(metrics.length, 6, 'Only one accessible control per field/row at current width');
  for (const m of metrics) {
    assert.equal(m.displayed, m.selected);
    assert(m.owner && m.arrow && m.textFits && m.inside && m.ariaHidden, JSON.stringify(m));
    assert(m.height >= (width < 1024 || touch ? 44 : 32) && m.nativeHeight >= (width < 1024 || touch ? 44 : 32), JSON.stringify(m));
    assert.equal(m.fontSize, width < 1024 || touch ? '16px' : '12px');
    if (m.active) assert.equal(m.cursor, 'pointer');
    assert(['rgb(125, 133, 145)', 'rgb(130, 140, 156)'].includes(m.border));
  }
  if (width >= 1024) {
    assert(await p.locator('table:visible td button[aria-label^="Edit "], table:visible td .gimerra-library-select').evaluateAll(nodes => nodes.every(el => { const r = el.getBoundingClientRect(), c = el.closest('td').getBoundingClientRect(); return r.left >= c.left && r.right <= c.right && r.top >= c.top && r.bottom <= c.bottom; })), 'No inline or Edit control overlaps another table cell');
  }
  const price = await p.locator('.gimerra-library-price:visible').evaluateAll(nodes => nodes.map(el => {
    const span = el.querySelector('span'), r = el.getBoundingClientRect(), sr = span.getBoundingClientRect();
    const range = document.createRange(); range.selectNodeContents(span);
    return [...range.getClientRects()].every(x => x.left >= sr.left - 1 && x.right <= sr.right + 1 && x.right <= r.right && x.bottom <= r.bottom);
  }));
  assert(price.length === 2 && price.every(Boolean), 'Full formatted price visible, even large imported amount');
  assert.equal(await p.locator('.gimerra-game-title:visible').filter({ hasText: name }).textContent(), name);
  await assertBounded(p);
}
try {
  {
    const { p, context } = await page({ width: 900, defaultFontSize: 12, os: 'dark' });
    assert.deepEqual(await p.evaluate(() => ({ pixels: matchMedia('(min-width: 1024px)').matches, rem: matchMedia('(min-width: 64rem)').matches })), { pixels: false, rem: true });
    await openFile(p); await library(p);
    await p.locator('table:visible').waitFor();
    assert.equal(await p.locator('.gimerra-game-title:visible').count(), 2);
    assert.equal(await p.locator('.gimerra-game-title').count(), 2);
    await assertBounded(p);
    const before = await diskData(p);
    await p.setViewportSize({ width: 767, height: 900 }); await p.locator('main article:visible').first().waitFor();
    assert.equal(await p.locator('.gimerra-game-title:visible').count(), 2);
    await p.setViewportSize({ width: 768, height: 900 }); await p.locator('table:visible').waitFor();
    assert.equal(await p.locator('.gimerra-game-title:visible').count(), 2);
    assert.equal(await p.locator('.gimerra-game-title').count(), 2);
    assert.deepEqual(await diskData(p), before);
    await assertBounded(p);
    await context.close(); done('12px renderer default font: converse pixel/rem mismatch and real 767↔768px breakpoint remain visible');
  }
  {
    const { p, context } = await page({ width: 1100, defaultFontSize: 20 });
    const query = await p.evaluate(() => ({ pixels: matchMedia('(min-width: 1024px)').matches, rem: matchMedia('(min-width: 64rem)').matches }));
    assert.deepEqual(query, { pixels: true, rem: false }, 'Chromium must actually use the larger default font in media queries');
    await openFile(p); await library(p);
    assert.equal(await p.locator('.gimerra-game-title:visible').count(), 2, 'Library remains visible at 1100px/20px default font');
    const checkLayout = async desktop => {
      if (desktop) await p.locator('table:visible').waitFor();
      else await p.locator('main article:visible').first().waitFor();
      assert.equal(await p.locator('.gimerra-game-title').count(), 2);
      assert.equal(await p.locator('.gimerra-game-title:visible').count(), 2);
      assert.equal(await p.locator('table:visible').count(), desktop ? 1 : 0);
      assert.equal(await p.locator('main article:visible').count(), desktop ? 0 : 2);
      const size = await control(p, 'Status', 'Normal game').evaluate(el => el.getBoundingClientRect().height);
      assert(size >= (desktop ? 32 : 44), 'Native targets follow actual breakpoint');
      await assertBounded(p);
    };
    await checkLayout(false);
    const before = await diskData(p);
    const field = () => control(p, 'Status', 'Normal game');
    await field().focus(); await p.keyboard.press('Tab'); await p.keyboard.press('Shift+Tab');
    await p.setViewportSize({ width: 1280, height: 900 }); await checkLayout(true);
    await p.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Status: Normal game');
    assert(await field().evaluate(el => el.matches(':focus-visible')));
    await p.setViewportSize({ width: 1279, height: 900 }); await checkLayout(false);
    await p.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Status: Normal game');
    assert.deepEqual(await diskData(p), before, 'Ordinary focus transfers without writes');
    const price = p.getByRole('button', { name: 'Price: Normal game', exact: true });
    const input = p.getByRole('textbox', { name: 'Price: Normal game', exact: true });
    await price.click(); await input.fill('88,25');
    await p.setViewportSize({ width: 1280, height: 900 }); await checkLayout(true); await input.waitFor();
    assert.equal(await input.inputValue(), '88,25'); assert(await input.evaluate(el => el === document.activeElement));
    await p.setViewportSize({ width: 1100, height: 900 }); await checkLayout(false); await input.waitFor();
    assert.equal(await input.inputValue(), '88,25'); assert(await input.evaluate(el => el === document.activeElement));
    assert.deepEqual(await diskData(p), before, 'Breakpoint crossings never commit a price draft');
    await input.press('Enter'); await waitSaved(p);
    const afterPrice = await diskData(p);
    assert.equal(afterPrice.revision, before.revision + 1);
    assert.equal(afterPrice.games.find(g => g.name === 'Normal game').boughtPrice, 88.25);
    await field().focus(); await p.evaluate(() => window.__fileTest.holdClose = true);
    await field().selectOption('Playing'); await p.waitForFunction(() => typeof window.__fileTest.releaseClose === 'function');
    await p.setViewportSize({ width: 1280, height: 900 }); await checkLayout(true);
    assert(await field().isDisabled()); assert.deepEqual(await diskData(p), afterPrice);
    await p.evaluate(() => window.__fileTest.releaseClose()); await waitSaved(p);
    await p.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Status: Normal game');
    const afterStatus = await diskData(p);
    assert.equal(afterStatus.revision, afterPrice.revision + 1);
    assert.equal(afterStatus.games.find(g => g.name === 'Normal game').backlogStatus, 'Playing');
    await context.close(); done('20px renderer default font: real 64rem breakpoint, ordinary/price focus handoff, pending-save protection and no duplicate writes');
  }
  // First visit follows OS continuously; explicit choice persists on reload and isolates demo.
  {
    const { p, context } = await page({ os: 'dark' });
    let m = await expectTheme(p, 'dark'); assert.equal(m.history[0], 'dark');
    assert.equal(await p.evaluate(() => localStorage.getItem('gimerra:theme')), null);
    await p.emulateMedia({ colorScheme: 'light' }); await expectTheme(p, 'light');
    await p.emulateMedia({ colorScheme: 'dark' }); await expectTheme(p, 'dark');
    await button(p, 'Settings').click(); await button(p, 'Light').click(); await p.keyboard.press('Escape'); await expectTheme(p, 'light');
    assert.equal(await p.evaluate(() => localStorage.getItem('gimerra:theme')), 'light');
    await p.reload(); await button(p, 'Open existing file').waitFor(); m = await expectTheme(p, 'light'); assert.equal(m.history[0], 'light');
    await button(p, 'Try demo').click(); await button(p, 'Dark').click(); await expectTheme(p, 'dark');
    assert.equal(await p.evaluate(() => localStorage.getItem('gimerra:theme')), 'light');
    await button(p, 'Exit demo').click(); await expectTheme(p, 'light');
    await context.close(); done('OS theme default and media changes; explicit preference reload; isolated demo theme restored');
  }
  {
    const { p, context } = await page({ os: 'light', preference: 'dark' });
    const m = await expectTheme(p, 'dark'); assert.equal(m.history[0], 'dark');
    await p.reload(); await button(p, 'Open existing file').waitFor(); await expectTheme(p, 'dark');
    await context.close(); done('Explicit dark overrides system light on initial bootstrap and reload');
  }
  for (const theme of ['light', 'dark']) for (const width of [320, 390, 768, 960, 1024, 1200, 1440]) {
    const lang = width === 960 || width === 1200 ? 'id' : 'en';
    const { p, context } = await page({ width, height: width === 320 ? 568 : 900, os: theme, lang });
    await expectTheme(p, theme);
    await openFile(p, undefined, lang);
    await assertShell(p, width, theme); await library(p, lang);
    await assertLabels(p, width);
    assert.equal(await p.locator('table:visible').count(), width >= 1024 ? 1 : 0);
    assert.equal(await p.locator('.gimerra-game-title').count(), 2, 'Mount a single responsive presentation, not duplicate rows and cards');
    const label = lang === 'id' ? 'Toko' : 'Store';
    const normalStore = control(p, label, 'Normal game');
    await normalStore.focus(); await p.keyboard.press('Home');
    // Keyboard selection can immediately write; the same safe file gate reports completion.
    await waitSaved(p); await normalStore.selectOption('Steam'); await waitSaved(p);
    assert.equal((await diskData(p)).games.find(g => g.name === 'Normal game').gameStore, 'Steam');
    await assertLabels(p, width);
    await control(p, 'Status', 'Normal game').focus();
    await p.keyboard.press('Tab'); await p.keyboard.press('Shift+Tab');
    assert(await control(p, 'Status', 'Normal game').evaluate(el => el === document.activeElement && el.matches(':focus-visible')));
    await p.waitForFunction(() => { const el = document.activeElement; return el?.matches('.gimerra-library-select select') && getComputedStyle(el.parentElement).outlineStyle === 'solid'; });
    const focus = await control(p, 'Status', 'Normal game').evaluate(el => ({ width: getComputedStyle(el.parentElement).outlineWidth, color: getComputedStyle(el.parentElement).outlineColor, focus: el.parentElement.matches(':focus-within'), token: getComputedStyle(el.parentElement).getPropertyValue('--erra-control-focus-width'), rootToken: getComputedStyle(document.documentElement).getPropertyValue('--erra-control-focus-width'), nativeOutline: getComputedStyle(el).outline, outline: getComputedStyle(el.parentElement).outline, dpr: devicePixelRatio }));
    assert.equal(focus.width, '2px', JSON.stringify(focus)); assert.equal(focus.color, theme === 'dark' ? 'rgb(243, 244, 246)' : 'rgb(17, 17, 17)');
    await button(p, `Edit ${name}`).click();
    const modal = p.getByRole('dialog', { name: 'Edit Game' }); await modal.waitFor();
    const input = modal.locator('#game-form-name');
    assert.equal(await input.evaluate(el => getComputedStyle(el).fontSize), width < 1024 ? '16px' : '14px');
    assert((await modal.boundingBox()).width <= Math.min(560, width));
    await p.keyboard.press('Escape'); await button(p, `Edit ${name}`).waitFor();
    await assertBounded(p);
    await context.close(); done(`${width}px ${theme}/${lang} full selected values, arrow, long title/stores/price, focus, modal and token geometry`);
  }
  // Every canonical enum and store option is fully legible after a real file commit.
  for (const lang of ['en', 'id']) {
    const { p, context } = await page({ width: 1024, os: lang === 'id' ? 'dark' : 'light', lang });
    await openFile(p, undefined, lang); await library(p, lang);
    const storeField = lang === 'id' ? 'Toko' : 'Store';
    for (const [field, values] of [
      ['Status', ['Not Started', 'Playing', 'On Hold', 'Completed', 'Replay Later', 'Abandoned']],
      ['Rating', ['S — Best', 'A — Great', 'B — Good', 'C — Bad', 'D — Trash', 'N/A — Not Started']],
      [storeField, [...new Set([...example.vocabularies.stores, store, 'Steam'])]],
    ]) {
      for (const value of values) {
        await control(p, field, 'Normal game').selectOption(value); await waitSaved(p);
        await assertLabels(p, 1024);
      }
    }
    // Software conversion remains the full editor's explicit Save; no hidden write on select.
    const before = await diskData(p);
    await control(p, 'Status', 'Normal game').selectOption('N/A — Software');
    await p.getByRole('dialog', { name: 'Edit Game' }).waitFor();
    assert.deepEqual(await diskData(p), before); await p.keyboard.press('Escape');
    const priceField = lang === 'id' ? 'Harga' : 'Price';
    const price = p.getByRole('button', { name: `${priceField}: ${name}`, exact: true });
    const row = p.locator('table:visible tbody tr').filter({ has: p.locator('.gimerra-game-title').filter({ hasText: name }) });
    const cell = row.locator('td').nth(3); const cellBefore = await cell.boundingBox();
    await price.click(); const editor = cell.locator('form'); await editor.waitFor();
    assert(await editor.evaluate(el => { const r = el.getBoundingClientRect(), c = el.closest('td').getBoundingClientRect(); return r.left >= c.left && r.right <= c.right && r.top >= c.top && r.bottom <= c.bottom; }));
    assert.equal(Math.round((await cell.boundingBox()).width), Math.round(cellBefore.width), 'Price edit does not resize table columns');
    assert.equal(await editor.getByRole('button').count(),0, 'No inline Save/Cancel');
    await editor.getByRole('textbox').press('Escape'); assert.deepEqual(await diskData(p), before);
    await button(p, lang === 'id' ? 'Sembunyikan harga' : 'Hide prices').click();
    assert.equal(await p.locator('.gimerra-library-price:visible').count(), 0);
    assert.equal(await p.getByRole('textbox', { name: `${priceField}: ${name}` }).count(), 0);
    await assertBounded(p);
    await context.close(); done(`${lang}: all native option values fully readable, Software review no mutation, price editor no column shift, privacy hides controls`);
  }
  {
    const { p, context } = await page({ width: 1440, touch: true, os: 'dark' });
    await openFile(p); await library(p); await assertLabels(p, 1440, true);
    await context.close(); done('Coarse-pointer desktop-width native selects retain 44px targets and 16px input text');
  }
  {
    const { p, context } = await page({ width: 720, height: 450 });
    await openFile(p); await library(p); await assertLabels(p, 720);
    // At 200% layout-equivalent 1440→720 viewport, reflow rather than compress labels.
    await control(p, 'Status', 'Normal game').selectOption('Playing'); await waitSaved(p);
    await p.getByRole('button', { name: `Price: ${name}`, exact: true }).click();
    await p.getByRole('textbox', { name: `Price: ${name}`, exact: true }).fill('42,75');
    await p.getByRole('textbox', { name: `Price: ${name}`, exact: true }).press('Enter'); await waitSaved(p);
    assert.equal((await diskData(p)).games[0].boughtPrice, 42.75); await assertBounded(p);
    await context.close(); done('200%-equivalent 720×450 layout: readable cards and verified direct-price save');
  }
  assert.deepEqual(errors, []);
  console.log(`Erra adoption: ${passed} scenario groups passed (production /gimerra/ entry, no page/console/network/CSP errors).`);
} finally { await browser.close(); await new Promise(resolve => server.httpServer.close(resolve)); }
