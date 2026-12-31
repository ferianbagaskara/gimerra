import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { installFileHarness, openFile, waitSaved } from './file-test-helpers.mjs';

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({
  ...(process.env.GIMERRA_CHROME_PATH ? { executablePath: process.env.GIMERRA_CHROME_PATH } : {}),
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const errors = [];
let checks = 0;
const reports = [];
const fixture = JSON.parse(await readFile('example-gimerra-data.json', 'utf8'));
const done = (name) => {
  checks++;
  reports.push(name);
  console.log('PASS', name);
};
const button = (p, name) => p.getByRole('button', { name, exact: true });
const nav = (p, name) => button(p.locator('nav:visible'), name);
const dialog = (p) => p.locator('[data-gimerra-dialog="true"]');
const heading = (p, name) => p.getByRole('heading', { name, exact: true });

async function makePage({
  width = 1440, height = 900, lang = 'en', theme = 'light', setup, supported = true,
} = {}) {
  const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  await context.addInitScript(
    ({ lang, theme }) => {
      // Seed appearance only at the start of a test; demo changes are local.
      if (!sessionStorage.getItem('test:prefs-seeded')) {
        localStorage.setItem('gimerra:lang', lang);
        localStorage.setItem('gimerra:theme', theme);
        sessionStorage.setItem('test:prefs-seeded', '1');
      }
      window.__uxOpens = 0;
      window.__uxWrites = 0;
      window.__uxCsp = [];
      const open = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (...args) {
        window.__uxOpens++;
        return open.apply(this, args);
      };
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        window.__uxWrites++;
        return put.apply(this, args);
      };
      const del = IDBObjectStore.prototype.delete;
      IDBObjectStore.prototype.delete = function (...args) {
        window.__uxWrites++;
        return del.apply(this, args);
      };
      document.addEventListener('securitypolicyviolation', (e) =>
        window.__uxCsp.push(e.violatedDirective)
      );
    },
    { lang, theme }
  );
  if (supported) await installFileHarness(context);
  else await context.addInitScript(() => {
    delete window.showOpenFilePicker;
    delete window.showSaveFilePicker;
  });
  if (setup) await context.addInitScript(setup.fn, setup.arg);
  const p = await context.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  p.on('request', (req) => {
    if (!req.url().startsWith(url) && !req.url().startsWith('blob:'))
      errors.push('External request: ' + req.url());
  });
  await p.goto(url);
  return { p, context };
}
const snapshot = (p) =>
  p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('gimerra-working-copy');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('records', 'readonly');
          const records = tx.objectStore('records').getAll();
          tx.oncomplete = () => {
            db.close();
            resolve(records.result);
          };
          tx.onabort = () => {
            db.close();
            reject(tx.error);
          };
        };
      })
  );
const counters = (p) => p.evaluate(() => ({ opens: window.__uxOpens, writes: window.__uxWrites }));
const prefs = (p) =>
  p.evaluate(() =>
    Object.fromEntries(
      Object.keys(localStorage)
        .sort()
        .map((k) => [k, localStorage.getItem(k)])
    )
  );
const activeRecord = async (p) => (await snapshot(p)).find((r) => r.id === 'active');
async function openExample(p) {
  await openFile(p, fixture);
}
async function switchGate(p) {
  await p.locator('header button[aria-label*=".json"]').click();
  await p.getByRole('button', { name: 'Close / Switch file' }).click();
  const safe = p.getByRole('dialog', { name: 'Save before switching?' });
  await Promise.race([safe.waitFor(), button(p, 'Try demo').waitFor()]);
  if (await safe.isVisible()) await button(safe, 'Keep recovery & switch').click();
  await button(p, 'Try demo').waitFor();
}
async function addGame(p, name) {
  await button(p, 'Add Game').click();
  await dialog(p).locator('#game-form-name').fill(name);
  await button(dialog(p), 'Add Game').click();
}
async function checkDemo(p) {
  await heading(p, 'Read-only demo').waitFor();
  assert.equal(await p.locator('[data-demo-preview]').count(), 1);
  for (const invalid of [
    'Add Game',
    'Sync JSON',
    'Start Playing',
    'Download backup JSON',
    'Edit Game',
    'Close / Switch file',
  ]) {
    assert.equal(
      await p.getByRole('button', { name: invalid, exact: false }).count(),
      0,
      'Demo must not expose ' + invalid
    );
  }
  assert.equal(await p.locator('header button[aria-label*=".json"]').count(), 0);
  assert.equal(
    await p.evaluate(() => {
      const event = new KeyboardEvent('keydown', {
        key: 's',
        ctrlKey: true,
        cancelable: true,
        bubbles: true,
      });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    }),
    true
  );
}
const geometry = (p) =>
  p.evaluate(() => {
    const doc = document.documentElement;
    const visibleNav = [...document.querySelectorAll('nav')].find(
      (e) => e.getBoundingClientRect().width > 0
    );
    const navRect = visibleNav?.getBoundingClientRect();
    const dlg = document.querySelector('[data-gimerra-dialog="true"]');
    const submit = dlg?.querySelector('button[type=submit]')?.getBoundingClientRect();
    return {
      overflow: doc.scrollWidth > innerWidth + 1,
      navFits: !navRect || (navRect.left >= -1 && navRect.right <= innerWidth + 1),
      footerFits:
        !submit ||
        (submit.top >= 0 &&
          submit.bottom <= innerHeight + 1 &&
          submit.left >= 0 &&
          submit.right <= innerWidth + 1),
      csp: window.__uxCsp,
    };
  });
async function checkGeometry(p, tag) {
  const g = await geometry(p);
  assert.equal(g.overflow, false, tag + ' horizontal overflow');
  assert.equal(g.navFits, true, tag + ' nav fit');
  assert.equal(g.footerFits, true, tag + ' footer fit');
  assert.deepEqual(g.csp, [], tag + ' CSP');
}
async function close(context) {
  await context.close();
}

try {
  // Clean demo, including reload with no live hydration or storage writes.
  {
    const { p, context } = await makePage();
    await button(p, 'Try demo').waitFor();
    const oldRecords = await snapshot(p),
      oldPrefs = await prefs(p),
      before = await counters(p);
    await button(p, 'Try demo').click();
    await checkDemo(p);
    await nav(p, 'Library').click();
    await heading(p, 'Library').waitFor();
    assert.equal(await p.locator('table tbody th button').count(), 0);
    await nav(p, 'Insights').click();
    await heading(p, 'Insights').waitFor();
    assert.deepEqual(await counters(p), before);
    assert.deepEqual(await prefs(p), oldPrefs);
    assert.deepEqual(await snapshot(p), oldRecords);
    await p.reload();
    await checkDemo(p);
    assert.deepEqual(await counters(p), { opens: 0, writes: 0 });
    await button(p, 'Exit demo').click();
    await button(p, 'Try demo').waitFor();
    assert.deepEqual(await snapshot(p), oldRecords);
    await close(context);
    done('fresh read-only demo, refresh without hydration, explicit exit');
  }

  // Linked library and resumable export survive same-tab preview and explicit reconnect.
  {
    const { p, context } = await makePage();
    await openExample(p);
    await addGame(p, 'Private synthetic collection entry');
    await waitSaved(p);
    await heading(p, 'Overview').waitFor();
    await button(p, 'Sync JSON').click();
    await dialog(p).getByText('Pending export saved in this browser', { exact: false }).waitFor();
    await dialog(p).locator('pre').waitFor();
    const prompt = await dialog(p).locator('pre').textContent();
    await dialog(p).getByRole('button', { name: 'Cancel', exact: true }).click();
    await switchGate(p);
    const saved = await snapshot(p),
      previousPrefs = await prefs(p),
      before = await counters(p);
    assert(saved.some((r) => r.id === 'ai-sync-pending'));
    await button(p, 'Try demo').click();
    await checkDemo(p);
    assert(!(await p.getByText('Private synthetic collection entry', { exact: true }).count()));
    await button(p, 'Settings').click();
    await button(p, 'Dark').click();
    await button(p, 'Indonesia').click();
    await p.keyboard.press('Escape');
    await heading(p, 'Demo baca-saja').waitFor();
    await button(p, 'Sembunyikan harga').click();
    await nav(p, 'Pustaka').click();
    assert.deepEqual(await counters(p), before);
    assert.deepEqual(await prefs(p), previousPrefs);
    await button(p, 'Keluar dari demo').click();
    await button(p, 'Try demo').waitFor();
    assert.equal(
      await p.evaluate(() => document.documentElement.classList.contains('dark')),
      false
    );
    assert.equal(await p.evaluate(() => document.activeElement?.id), 'try-demo');
    assert.deepEqual(await snapshot(p), saved);
    await button(p, 'Try demo').click();
    await p.reload();
    await checkDemo(p);
    assert.deepEqual(await counters(p), { opens: 0, writes: 0 });
    await button(p, 'Exit demo').click();
    await button(p, 'Open existing file').waitFor();
    assert.deepEqual(await snapshot(p), saved);
    await openFile(p);
    await heading(p, 'Overview').waitFor();
    await button(p, 'Sync JSON').click();
    await dialog(p).locator('pre').waitFor();
    assert.equal(await dialog(p).locator('pre').textContent(), prompt);
    await close(context);
    done('retained draft, raw/previous records, AI ticket and persisted preferences unchanged');
  }

  // Native file mock: existing handle stays untouched during demo and returns on exit.
  {
    const { p, context } = await makePage({
      setup: {
        arg: fixture,
        fn: (data) => {
          window.__mock = { raw: JSON.stringify(data), reads: 0, writes: 0 };
          const handle = {
            kind: 'file',
            name: 'synthetic-linked.json',
            queryPermission: async () => 'granted',
            requestPermission: async () => 'granted',
            getFile: async () => {
              window.__mock.reads++;
              return new File([window.__mock.raw], 'synthetic-linked.json', { lastModified: 1 });
            },
            createWritable: async () => {
              window.__mock.writes++;
              return { write: async () => {}, close: async () => {}, abort: async () => {} };
            },
          };
          window.showOpenFilePicker = async () => [handle];
          window.showSaveFilePicker = async () => handle;
        },
      },
    });
    await button(p, 'Open existing file').click();
    await p.getByRole('button', { name: /Saved to file/ }).waitFor();
    await switchGate(p);
    const before = await p.evaluate(() => ({ ...window.__mock })),
      records = await snapshot(p),
      io = await counters(p);
    await button(p, 'Try demo').click();
    await checkDemo(p);
    await nav(p, 'Library').click();
    await nav(p, 'Insights').click();
    assert.deepEqual(await p.evaluate(() => window.__mock), before);
    assert.deepEqual(await counters(p), io);
    await button(p, 'Exit demo').click();
    await button(p, 'Open existing file').click();
    await p.getByRole('button', { name: /Saved to file/ }).waitFor();
    assert.deepEqual(await snapshot(p), records);
    assert.equal((await p.evaluate(() => window.__mock)).writes,before.writes);
    await close(context);
    done('safe explicit reopen after demo, zero demo writes');
  }

  // Volatile mutation, unload protection, safe gate with no preview.
  {
    const { p, context } = await makePage();
    await openExample(p);
    await p.evaluate(() => {
      const txn = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function (name, mode, opts) {
        if (mode === 'readwrite') throw new Error('synthetic storage unavailable');
        return txn.call(this, name, mode, opts);
      };
    });
    await addGame(p, 'Unsaved synthetic edit');
    await p.getByRole('button', { name: /Temporary copy/ }).waitFor();
    const unloadBlocked = () =>
      p.evaluate(() => {
        const event = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
      });
    assert.equal(await unloadBlocked(), true);
    await p.locator('header button[aria-label*=".json"]').click();
    await p.getByRole('button', { name: 'Close / Switch file' }).click();
    await dialog(p)
      .getByText('Your latest changes are not confirmed in browser storage.', { exact: false })
      .waitFor();
    await button(dialog(p), 'Keep recovery & switch').click();
    assert.equal(await button(p, 'Try demo').count(), 0);
    assert.equal(await unloadBlocked(), true);
    assert.equal(await button(p, 'Return to connected file').count(), 0);
    assert.equal(await button(p, 'Download recovery JSON').isVisible(), true);
    assert((await activeRecord(p)).data.games.every((g) => g.name !== 'Unsaved synthetic edit'));
    const download = p.waitForEvent('download');
    await button(p, 'Download recovery JSON').click();
    const stream = await (await download).createReadStream();
    let bytes = '';
    for await (const chunk of stream) bytes += chunk;
    assert(JSON.parse(bytes).games.some((g) => g.name === 'Unsaved synthetic edit'));
    await close(context);
    done('unsafe temporary edits block demo and preserve unload guard and recovery');
  }

  // Prevent outstanding picker or AI export completion from overlapping demo.
  {
    const { p, context } = await makePage({
      setup: {
        fn: () => {
          window.showOpenFilePicker = () =>
            new Promise((resolve) => {
              window.__finishPicker = () => resolve([]);
            });
          window.showSaveFilePicker = async () => {
            throw new DOMException('cancelled', 'AbortError');
          };
        },
      },
    });
    await button(p, 'Open existing file').click();
    assert.equal(await button(p, 'Try demo').isDisabled(), true);
    await p.evaluate(() => window.__finishPicker());
    await button(p, 'Try demo').waitFor();
    await p.waitForFunction(() => !document.getElementById('try-demo').disabled);
    await close(context);
    done('pending file picker blocks demo until it settles');
  }

  // A pending AI preparation can outlive the modal. Preview may not start
  // until that earlier live operation has settled, even after Close/Switch.
  {
    const { p, context } = await makePage();
    await openExample(p);
    await p.evaluate(() => {
      const original = SubtleCrypto.prototype.digest;
      SubtleCrypto.prototype.digest = function (...args) {
        SubtleCrypto.prototype.digest = original;
        return new Promise((resolve, reject) => {
          window.__finishDigest = () => original.apply(this, args).then(resolve, reject);
        });
      };
    });
    await button(p, 'Sync JSON').click();
    await p.waitForFunction(() => typeof window.__finishDigest === 'function');
    await dialog(p).getByRole('button', { name: 'Cancel', exact: true }).click();
    await switchGate(p);
    assert.equal(await button(p, 'Try demo').isDisabled(), true);
    await p.evaluate(() => window.__finishDigest());
    await p.waitForFunction(() => !document.getElementById('try-demo').disabled);
    const original = await snapshot(p),
      before = await counters(p);
    assert(original.some((r) => r.id === 'ai-sync-pending'));
    await button(p, 'Try demo').click();
    await checkDemo(p);
    assert.deepEqual(await counters(p), before);
    assert.deepEqual(await snapshot(p), original);
    await close(context);
    done('pending AI export blocks demo until durable ticket operation settles');
  }

  // The existing copy fallback must cooperate with accessible dialog focus containment.
  {
    const { p, context } = await makePage();
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
      origin: new URL(url).origin,
    });
    await openExample(p);
    await button(p, 'Sync JSON').click();
    await dialog(p).locator('pre').waitFor();
    const prompt = await dialog(p).locator('pre').textContent();
    await p.evaluate(() => {
      Clipboard.prototype.writeText = async () => {
        throw new Error('synthetic clipboard denied');
      };
      const exec = document.execCommand.bind(document);
      document.execCommand = (cmd, ...args) => {
        if (cmd === 'copy') {
          const current = document.activeElement;
          window.__copyScopeValid =
            current instanceof HTMLTextAreaElement &&
            !!current.closest('[data-gimerra-dialog="true"]');
        }
        return exec(cmd, ...args);
      };
    });
    await button(dialog(p), 'Copy Prompt Only').click();
    await dialog(p).getByText('Copied', { exact: true }).waitFor();
    assert.equal(await p.evaluate(() => window.__copyScopeValid), true);
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), prompt);
    assert.equal(await p.locator('textarea.sr-only').count(), 0);
    await close(context);
    done('actual clipboard fallback stays inside focus-trapped dialog and removes hidden prompt');
  }

  // Denied session marker: no preview and no working-copy mutation.
  {
    const { p, context } = await makePage({
      setup: {
        fn: () => {
          const set = Storage.prototype.setItem;
          Storage.prototype.setItem = function (key, value) {
            if (key === 'gimerra:demo-preview') throw new Error('synthetic marker blocked');
            return set.call(this, key, value);
          };
        },
      },
    });
    const before = await snapshot(p);
    await button(p, 'Try demo').click();
    await p
      .getByRole('alert')
      .filter({ hasText: 'The demo could not be started safely' })
      .waitFor();
    assert.equal(await p.locator('[data-demo-preview]').count(), 0);
    assert.deepEqual(await snapshot(p), before);
    assert.equal(await button(p, 'Load example library').count(), 0);
    assert.equal(await button(p, 'Import JSON copy').count(), 0);
    await openFile(p, fixture);
    await close(context);
    done('blocked preview marker preserves real-file entry without browser-edit bypass');
  }

  // Recovery after linked disk save interruption: browser copy retained, no active disk link.
  {
    const { p, context } = await makePage();
    await openExample(p);
    await p.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open('gimerra-working-copy');
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const db = req.result,
              tx = db.transaction('records', 'readwrite'),
              store = tx.objectStore('records');
            const read = store.get('active');
            read.onsuccess = () =>
              store.put({
                ...read.result,
                meta: { ...read.result.meta, hasDiskTarget: true, hasUnsavedDiskChanges: true },
              });
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
          };
        })
    );
    const before = await snapshot(p);
    await p.reload();
    await p.getByText('Recovery copy available', { exact: true }).waitFor();
    assert.equal(await button(p, 'Add Game').count(), 0);
    assert.equal(await button(p, 'Return to connected file').count(), 0);
    assert.equal(await button(p, 'Download recovery JSON').isVisible(), true);
    assert.equal(await button(p, 'Save recovery to new file').isVisible(), true);
    assert.deepEqual(await snapshot(p), before);
    assert.equal(await button(p, 'Try demo').count(), 0);
    await close(context);
    done('recovered detached dirty copy is truthful and preview remains blocked');
  }

  // Removed editable-example/import routes cannot replace retained recovery.
  {
    const { p, context } = await makePage();
    await openExample(p);
    await addGame(p, 'Kept recovery entry');
    await waitSaved(p);
    await switchGate(p);
    const before = await snapshot(p);
    assert.equal(await button(p, 'Load example library').count(), 0);
    assert.equal(await button(p, 'Import JSON copy').count(), 0);
    await p.evaluate(() => { window.__fileTest.openCancelled = true; });
    await button(p, 'Open existing file').click();
    await button(p, 'Try demo').waitFor();
    assert.deepEqual(await snapshot(p), before);
    await p.evaluate(() => { window.__fileTest.openCancelled = false; });
    await button(p, 'Open existing file').click();
    await nav(p, 'Library').click();
    await button(p.locator('table'), 'Edit Kept recovery entry').waitFor();
    await close(context);
    done('removed browser edit routes and cancelled picker preserve the retained library');
  }

  // Unsupported browsers remain useful for demo and recovery, never normal edits.
  {
    const { p, context } = await makePage({ supported: false });
    await button(p, 'Try demo').waitFor();
    assert.equal(await button(p, 'Open existing file').isDisabled(), true);
    assert.equal(await button(p, 'Create new file').isDisabled(), true);
    assert.equal(await button(p, 'Import JSON copy').count(), 0);
    assert.equal(await button(p, 'Load example library').count(), 0);
    await button(p, 'Try demo').click();
    await checkDemo(p);
    await nav(p, 'Library').click();
    await checkGeometry(p, 'unsupported demo');
    await button(p, 'Exit demo').click();
    assert.equal(await button(p, 'Open existing file').isDisabled(), true);
    await close(context);
    done('unsupported browser has read-only demo but no editable browser fallback');
  }

  // Active filter count and values remain visible after closing disclosure.
  {
    const { p, context } = await makePage();
    await openExample(p);
    await nav(p, 'Library').click();
    await heading(p, 'Library').waitFor();
    assert.equal(await p.getByLabel('Priority', { exact: true }).count(), 0);
    await button(p, 'More filters').click();
    await p.getByLabel('Priority', { exact: true }).selectOption('P1 — Must Play');
    await p.getByLabel('Rating', { exact: true }).selectOption('S — Best');
    await p.getByLabel('Experience', { exact: true }).selectOption('Epic Adventure');
    await p.getByLabel('Categories', { exact: true }).selectOption('RPG');
    await p.getByLabel('Store', { exact: true }).selectOption('Steam');
    await button(p, 'More filters (5)').click();
    assert.equal(await p.getByLabel('Priority', { exact: true }).count(), 0);
    assert.equal(await p.getByText(/Active filters \(5\)/).isVisible(), true);
    assert.equal(await p.locator('table tbody tr').count(), 1);
    await p.getByRole('searchbox').fill('missing-name');
    assert.equal(await p.getByText('No games match your current filters.').isVisible(), true);
    await button(p, 'Clear filters').first().click();
    assert.equal(await p.locator('table tbody tr').count(), 4);
    assert.equal(
      await p.getByRole('searchbox').evaluate((e) => e === document.activeElement),
      true
    );
    await p.locator('#library-sort').selectOption('price-desc');
    assert.equal(await p.locator('table .gimerra-game-title').first().textContent(), "Baldur's Gate 3");
    await p.getByLabel('Status', { exact: true }).selectOption('Playing');
    assert.equal(await p.locator('table tbody tr').count(), 2);
    await close(context);
    done('all advanced filters compose, remain visible when collapsed, and clear accessibly');
  }

  // Game editor: disclosure keeps data, Software normalization only saved when intended.
  {
    const { p, context } = await makePage();
    await openExample(p);
    await button(p, 'Add Game').click();
    const form = dialog(p);
    assert.equal(await form.locator('#game-form-price').count(), 0);
    await button(form, 'Add Game').click();
    await form.getByText('Please enter a game name.').waitFor();
    assert.equal(
      await form.locator('#game-form-name').evaluate((e) => e === document.activeElement),
      true
    );
    await form.locator('#game-form-name').fill('UX synthetic');
    await form.locator('#game-form-status').selectOption('Playing');
    await form.locator('#game-form-rating').selectOption('A — Great');
    await form.getByRole('button', { name: /Purchase details/ }).click();
    await form.locator('#game-form-price').fill('125000');
    await form.locator('#game-form-store').selectOption('EGS');
    await form.getByRole('button', { name: /Purchase details/ }).click();
    assert.equal(await form.locator('#game-form-price').count(), 0);
    await form.getByRole('button', { name: /Optional AI Tags/ }).click();
    await form.locator('#game-form-priority').selectOption('P1 — Must Play');
    await form.locator('#game-form-experience').selectOption('Epic Adventure');
    await button(form, 'RPG').click();
    await form.locator('#game-form-status').selectOption('N/A — Software');
    assert.equal(await form.locator('#game-form-priority').count(), 0);
    await form.locator('#game-form-status').selectOption('Playing');
    assert.equal(await form.locator('#game-form-rating').inputValue(), 'A — Great');
    assert.equal(await form.locator('#game-form-priority').inputValue(), 'P1 — Must Play');
    await form.getByRole('button', { name: /Optional AI Tags/ }).click();
    await button(form, 'Add Game').click();
    await waitSaved(p);
    const saved = (await activeRecord(p)).data.games.find((g) => g.name === 'UX synthetic');
    assert.equal(saved.boughtPrice, 125000);
    assert.equal(saved.gameStore, 'EGS');
    assert.equal(saved.playPriority, 'P1 — Must Play');
    assert.equal(saved.myRating, 'A — Great');
    assert.deepEqual(saved.category, ['RPG']);
    await nav(p, 'Library').click();
    await button(p.locator('table'), 'Edit UX synthetic').click();
    await dialog(p).locator('#game-form-status').selectOption('N/A — Software');
    await button(dialog(p), 'Save Changes').click();
    await waitSaved(p);
    const software = (await activeRecord(p)).data.games.find((g) => g.name === 'UX synthetic');
    assert.equal(software.boughtPrice, saved.boughtPrice);
    assert.equal(software.myRating, 'N/A — Software');
    assert.equal(software.playPriority, 'N/A — Software');
    assert.equal(software.gameplayExperience, '');
    assert.deepEqual(software.category, []);
    await button(p, 'Settings').click();
    await p.locator('#gimerra-currency-select').selectOption('USD');
    await p.keyboard.press('Escape');
    await waitSaved(p);
    assert.equal(
      (await activeRecord(p)).data.games.find((g) => g.name === 'UX synthetic').boughtPrice,
      saved.boughtPrice
    );
    await close(context);
    done('progressive editor keeps price, store, tags; Software and currency semantics preserved');
  }

  // Imported precision and zero-price semantics, without schema changes.
  {
    const { p, context } = await makePage();
    const precise = structuredClone(fixture);
    precise.games[0].boughtPrice = 123.456789;
    precise.games[1].boughtPrice = 0;
    await openFile(p, precise);
    await waitSaved(p);
    await nav(p, 'Library').click();
    await button(p.locator('table'), `Edit ${precise.games[0].name}`).click();
    const form = dialog(p);
    await form.getByRole('button', { name: /Purchase details/ }).click();
    await form.locator('#game-form-name').fill('Renamed precise price');
    await button(form, 'Save Changes').click();
    await waitSaved(p);
    let record = await activeRecord(p);
    assert.equal(record.data.games[0].boughtPrice, 123.456789);
    assert.equal(record.data.games[1].boughtPrice, 0);
    await nav(p, 'Insights').click();
    await p.getByText('Zero-price Games', { exact: true }).waitFor();
    await p
      .getByText('0 includes both free games and prices not recorded.', { exact: true })
      .waitFor();
    await button(p, 'Hide prices').click();
    await nav(p, 'Library').click();
    await button(p.locator('table'), 'Edit Renamed precise price').click();
    const purchase = dialog(p).getByRole('button', { name: /Purchase details/ });
    assert.equal(await purchase.getAttribute('aria-expanded'), 'false');
    assert((await purchase.textContent()).includes('••••••'));
    assert.equal(await dialog(p).locator('#game-form-price').count(), 0);
    await p.keyboard.press('Escape');
    await close(context);
    done(
      'unmodified price precision, explicit zero semantics and private purchase summary preserved'
    );
  }

  // No games means no fabricated rate; existing Add Game entry stays actionable.
  {
    const { p, context } = await makePage();
    const empty = { ...fixture, games: [] };
    await openFile(p, empty);
    await waitSaved(p);
    await p.getByText('Add a playable game to see completion.', { exact: true }).waitFor();
    assert.equal(await p.locator('main meter').count(), 0);
    await button(p, 'Add your first game').click();
    await dialog(p).locator('#game-form-name').waitFor();
    await p.keyboard.press('Escape');
    await close(context);
    done('empty overview explains unavailable completion and allows first game');
  }

  // EN/ID × light/dark × 320/390/1440 real usable app and demo.
  for (const lang of ['en', 'id'])
    for (const theme of ['light', 'dark'])
      for (const [width, height] of [
        [320, 568],
        [390, 844],
        [1440, 900],
      ]) {
        const { p, context } = await makePage({ lang, theme, width, height });
        const english = lang === 'en';
        const tag = `${lang}/${theme}/${width}`;
        await button(p, english ? 'Try demo' : 'Coba demo').click();
        await heading(p, english ? 'Read-only demo' : 'Demo baca-saja').waitFor();
        await checkGeometry(p, tag + ' demo overview');
        await nav(p, english ? 'Library' : 'Pustaka').click();
        await button(p, width>=1024 ? (english ? 'More filters' : 'Filter lainnya') : (english ? 'Filters & sort' : 'Filter & urutkan')).click();
        await checkGeometry(p, tag + ' demo library');
        await nav(p, english ? 'Insights' : 'Wawasan').click();
        await checkGeometry(p, tag + ' demo insights');
        await button(p, english ? 'Exit demo' : 'Keluar dari demo').click();
        await openFile(p, fixture, lang);
        await waitSaved(p);
        await checkGeometry(p, tag + ' live overview');
        await nav(p, english ? 'Library' : 'Pustaka').click();
        await checkGeometry(p, tag + ' live library');
        await button(p, english ? 'Add Game' : 'Tambah').click();
        const modal = dialog(p);
        await modal
          .getByRole('button', { name: english ? /Purchase details/ : /Detail pembelian/ })
          .click();
        await modal
          .getByRole('button', { name: english ? /Optional AI Tags/ : /Tag AI Opsional/ })
          .click();
        await checkGeometry(p, tag + ' editor');
        await p.keyboard.press('Escape');
        await nav(p, english ? 'Insights' : 'Wawasan').click();
        await checkGeometry(p, tag + ' live insights');
        await close(context);
        done('responsive ' + tag);
      }
  assert.deepEqual(errors, [], 'Unexpected page/console/network errors');
  console.log(
    `[UX-COMFORT] Passed: ${checks} scenario groups; no page/console/network/CSP errors.`
  );
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
