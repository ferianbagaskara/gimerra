import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { installFileHarness, openFile, waitSaved, diskData, savedTargetData, example } from './file-test-helpers.mjs';

const server = await preview({ base: '/gimerra/', preview: { host: '127.0.0.1', port: 0 } });
const browser = await chromium.launch({ ...(process.env.GIMERRA_CHROME_PATH ? { executablePath: process.env.GIMERRA_CHROME_PATH } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const url = server.resolvedUrls.local[0];
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const card = p => p.locator('main section:visible').first();
const errors = [];
let scenarios = 0;
const done = message => { scenarios++; console.log('PASS', message); };
const near = (got, expected, message, tolerance = 1) => assert(Math.abs(got - expected) <= tolerance, `${message}: ${got} ≠ ${expected}`);
const raw = p => p.evaluate(() => localStorage.getItem('__gimerra_test_file__'));
async function make({ width = 1440, height = 900, theme = 'light', lang = 'en', touch = false, defaultFont, unsupported = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: 'reduce', hasTouch: touch, acceptDownloads: true });
  if (!unsupported) await installFileHarness(context, example);
  else await context.addInitScript(() => { window.showOpenFilePicker = undefined; window.showSaveFilePicker = undefined; });
  await context.addInitScript(lang => localStorage.setItem('gimerra:lang', lang), lang);
  const p = await context.newPage();
  if (defaultFont !== undefined) {
    const cdp = await context.newCDPSession(p);
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: defaultFont, fixed: defaultFont } });
  }
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('request', r => { if (!r.url().startsWith(new URL(url).origin + '/') && !r.url().startsWith('blob:')) errors.push(`Unexpected outbound ${r.url()}`); });
  await p.goto(url);
  await button(p, lang === 'id' ? 'Buka file yang ada' : 'Open existing file').waitFor();
  await p.evaluate(() => document.fonts.ready);
  return { p, context };
}
async function metrics(p) {
  return p.evaluate(() => {
    const rect = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return {
      x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom,
      padding: [s.paddingTop,s.paddingRight,s.paddingBottom,s.paddingLeft].map(parseFloat),
      marginTop: parseFloat(s.marginTop), border: [s.borderTopWidth,s.borderRightWidth,s.borderBottomWidth,s.borderLeftWidth].map(parseFloat),
      borderColor: [s.borderTopColor,s.borderRightColor,s.borderBottomColor,s.borderLeftColor],
      radius: parseFloat(s.borderTopLeftRadius), shadow: s.boxShadow, bg: s.backgroundColor,
      color: s.color, font: parseFloat(s.fontSize), line: parseFloat(s.lineHeight), weight: s.fontWeight, tracking: parseFloat(s.letterSpacing),
      minHeight: parseFloat(s.minHeight), textAlign: s.textAlign,
    }; };
    const section = document.querySelector('main section');
    const heading = section.querySelector('h1'), subtitle = heading.nextElementSibling;
    const [open, create, demo] = section.querySelectorAll('button');
    const demoBlock = demo.parentElement, demoText = demoBlock.querySelector('p');
    const privacyIcon = section.querySelector('svg.lucide-hard-drive'), privacyBlock = privacyIcon.parentElement;
    const header = document.querySelector('header'), main = document.querySelector('main');
    return {
      width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight,
      desktop: matchMedia('(min-width: 60rem)').matches, touch: matchMedia('(pointer: coarse)').matches,
      header: rect(header), main: rect(main), card: rect(section), heading: rect(heading), subtitle: rect(subtitle),
      settings: rect(header.querySelector('button')), settingsIcon: rect(header.querySelector('button svg')),
      open: rect(open), create: rect(create), demo: rect(demo), icons: [open,create,demo].map(el=>rect(el.querySelector('svg'))),
      demoBlock: rect(demoBlock), demoText: rect(demoText), privacy: rect(privacyBlock), privacyIcon: rect(privacyIcon), privacyText: rect(privacyBlock.querySelector('p')), privacySecond: rect(privacyBlock.querySelectorAll('p')[1]),
    };
  });
}
async function validateFresh(p, theme, expectedDesktop) {
  const m = await metrics(p);
  const structural = theme === 'dark' ? 'rgb(42, 48, 60)' : 'rgb(230, 232, 236)';
  const control = theme === 'dark' ? 'rgb(130, 140, 156)' : 'rgb(125, 133, 145)';
  const elevated = theme === 'dark' ? 'rgb(30, 34, 43)' : 'rgb(255, 255, 255)';
  const surface = theme === 'dark' ? 'rgb(23, 26, 33)' : 'rgb(255, 255, 255)';
  const muted = theme === 'dark' ? 'rgb(156, 163, 175)' : 'rgb(98, 107, 121)';
  const gutter = expectedDesktop ? 24 : 16, outer = expectedDesktop ? 32 : 24, padding = expectedDesktop ? 20 : 16;
  const controlHeight = expectedDesktop && !m.touch ? 40 : 44;
  assert.equal(m.desktop, expectedDesktop);
  assert.equal(m.header.h, expectedDesktop ? 82 : 76);
  assert.equal(m.header.w, Math.min(m.width, 1200));
  assert.deepEqual([m.header.padding[1],m.header.padding[3]], [gutter,gutter]);
  assert.equal(m.main.w, Math.min(m.width,1200)); assert.deepEqual(m.main.padding,[outer,gutter,outer,gutter]);
  near(m.card.w, Math.min(560,m.main.w-gutter*2), 'border-box card width');
  near(m.card.x+m.card.w/2,m.width/2,'card horizontal center');
  const remaining = m.height-m.header.bottom;
  if (m.card.h+outer*2 <= remaining) near(m.card.y,m.header.bottom+(remaining-m.card.h)/2,'center in remaining viewport');
  else { near(m.card.y,m.header.bottom+outer,'tall card top remains reachable'); assert(m.scrollHeight >= m.card.bottom+outer-1); }
  assert.deepEqual(m.card.padding,[padding,padding,padding,padding]);
  assert.equal(m.card.radius, expectedDesktop ? 24 : 16); assert.equal(m.card.bg,surface); assert.equal(m.card.shadow,'none');
  assert(m.card.border.every(x=>x===1)); assert(m.card.borderColor.every(x=>x===structural));
  assert.equal(m.heading.font,20); assert.equal(m.heading.line,26); assert.equal(m.heading.weight,'600'); near(m.heading.tracking,-.5,'heading tracking',.01);
  assert.equal(m.subtitle.font,14); assert.equal(m.subtitle.line,21); assert.equal(m.subtitle.color,muted);
  near(m.subtitle.y-m.heading.bottom,8,'heading/subtitle gap'); near(m.open.y-m.subtitle.bottom,20,'subtitle/actions gap');
  near(m.create.y-m.open.bottom,8,'file actions gap');
  near(m.demoBlock.y-m.create.bottom,20,'demo divider gap'); assert.equal(m.demoBlock.border[0],1); assert.equal(m.demoBlock.borderColor[0],structural); assert.equal(m.demoBlock.padding[0],16);
  near(m.demoText.y-m.demo.bottom,8,'demo explanatory gap'); assert.equal(m.demoText.font,12); assert.equal(m.demoText.line,18); assert.equal(m.demoText.color,muted);
  near(m.privacy.y-m.demoBlock.bottom,20,'privacy divider gap'); assert.equal(m.privacy.border[0],1); assert.equal(m.privacy.borderColor[0],structural); assert.equal(m.privacy.padding[0],16);
  assert.equal(m.privacyText.font,12); assert.equal(m.privacyText.line,18); assert.equal(m.privacyText.color,muted); assert.equal(m.privacyText.textAlign,'left'); near(m.privacySecond.y-m.privacyText.bottom,4,'shared privacy paragraph gap');
  near(m.privacyIcon.w,16,'privacy icon'); near(m.privacyIcon.h,16,'privacy icon');
  for(const a of [m.open,m.create,m.demo]){
    near(a.w,m.card.w-2*padding-2,'full width action'); assert.equal(a.minHeight,controlHeight); assert(a.h>=controlHeight); assert.equal(a.radius,999); assert.equal(a.font,14); assert.equal(a.line,21);
  }
  assert(m.open.border.every(x=>x===0)); assert.equal(m.open.bg,'rgb(255, 138, 76)'); assert.equal(m.open.color,'rgb(17, 17, 17)');
  for(const a of [m.create,m.demo]) { assert(a.border.every(x=>x===1)); assert(a.borderColor.every(x=>x===control)); assert.equal(a.bg,elevated); }
  for(const [index,svg] of m.icons.entries()) { near(svg.w,16,'action icon width'); near(svg.h,16,'action icon height'); assert.equal(svg.color,[m.open,m.create,m.demo][index].color,'icon inherits action text ink'); }
  near(m.settings.w,controlHeight,'header settings width'); near(m.settings.h,controlHeight,'header settings height'); near(m.settingsIcon.w,16,'header icon width'); near(m.settingsIcon.h,16,'header icon height');
  assert.equal(await p.locator('header button').count(),1); assert.equal(await p.locator('header').getByText('Gimerra',{exact:true}).count(),1);
  assert.equal(await card(p).getByText('Gimerra',{exact:true}).count(),0); assert.equal(await card(p).locator('svg').count(),4,'Fresh card contains only action/privacy icons, never a second brand mark'); assert.equal(await p.locator('h1:visible').count(),1);
  assert(m.scrollWidth<=m.width+1,'No horizontal page overflow');
  // The bottom action remains reachable on very short or tall-content screens.
  await card(p).locator('button').last().scrollIntoViewIfNeeded();
  const demoRect=await card(p).locator('button').last().boundingBox(); assert(demoRect.y>=-1 && demoRect.y+demoRect.height<=m.height+1);
  const privacy=p.locator('.erra-welcome-privacy'); await privacy.scrollIntoViewIfNeeded();
  const privacyRect=await privacy.boundingBox(); assert(privacyRect.y>=-1 && privacyRect.y+privacyRect.height<=m.height+1,'Privacy note remains reachable by natural scroll');
}
try {
  for(const theme of ['light','dark']) for(const [width,height] of [[320,480],[320,568],[390,844],[768,1024],[959,900],[960,900],[1024,900],[1440,900]]) {
    const {p,context}=await make({width,height,theme}); await validateFresh(p,theme,width>=960); await context.close(); done(`${width}x${height} ${theme}: canonical welcome geometry and safe page scroll`);
  }
  for(const [width,desktop] of [[1199,false],[1200,true]]){
    const {p,context}=await make({width,defaultFont:20});
    assert.equal(await p.evaluate(()=>matchMedia('(min-width:60rem)').matches),desktop);
    assert.equal(await p.evaluate(()=>matchMedia('(min-width:960px)').matches),true);
    await validateFresh(p,'light',desktop); await context.close(); done(`20px browser font ${width}px: real 60rem welcome threshold`);
  }
  {
    const {p,context}=await make({width:1440,touch:true,theme:'dark'}); await validateFresh(p,'dark',true); await context.close(); done('desktop coarse-pointer welcome actions retain 44px minimum');
  }
  {
    const {p,context}=await make({width:390,height:844,theme:'dark',lang:'id'});
    await validateFresh(p,'dark',false); const settings=button(p,'Pengaturan'); await settings.focus(); await p.keyboard.press('Enter');
    await p.getByRole('region',{name:'Pengaturan'}).waitFor(); await p.keyboard.press('Escape');
    await p.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Pengaturan');
    await p.keyboard.press('Tab');
    const open=button(p,'Buka file yang ada'); assert(await open.evaluate(el=>el===document.activeElement && el.matches(':focus-visible')));
    const original=await raw(p); await open.press('Enter'); await waitSaved(p); assert.equal(await raw(p),original);
    await context.close(); done('Indonesian welcome/settings, keyboard focus and actual file open without rewriting');
  }
  {
    const {p,context}=await make({width:320,height:480,unsupported:true});
    assert(await button(p,'Open existing file').isDisabled()); assert(await button(p,'Create new file').isDisabled());
    const accessHelp=p.locator('#welcome-file-access-help'); await accessHelp.waitFor();
    assert.equal(await p.getByText(/Editing needs a browser with direct file access/).count(),1);
    for(const name of ['Open existing file','Create new file']) assert.equal(await button(p,name).getAttribute('aria-describedby'),'welcome-file-access-help');
    const helpRect=await accessHelp.boundingBox(), createRect=await button(p,'Create new file').boundingBox(); near(helpRect.y-createRect.y-createRect.height,8,'unsupported reason adjacent to disabled actions');
    await button(p,'Try demo').click(); await p.getByText('Read-only demo',{exact:true}).waitFor();
    assert.equal(await button(p,'Add Game').count(),0); await button(p,'Exit demo').click(); await button(p,'Try demo').waitFor();
    await context.close(); done('unsupported browser remains read-only demo and recovery only');
  }
  {
    const {p,context}=await make({width:320,height:480,theme:'dark'});
    const longFile='local-'.repeat(30)+'game-library.json'; await p.evaluate(name=>window.__fileTestHandle.name=name,longFile);
    await openFile(p); const original=await diskData(p); await button(p.locator('nav:visible'),'Library').click();
    await p.evaluate(()=>window.__fileTest.failWrite=true);
    await p.locator('.gimerra-library-select:visible').getByRole('combobox',{name:`Status: ${example.games[0].name}`,exact:true}).selectOption('Completed');
    await p.getByText(/Synthetic write failure/).first().waitFor(); await p.reload();
    const recovery=card(p).getByText('Recovery copy available',{exact:true}); await recovery.waitFor();
    const panel=p.locator('[data-erra-welcome-recovery]'); await panel.waitFor();
    assert.equal(await panel.getByText('Recovery copy available',{exact:true}).count(),1);
    assert.equal(await panel.evaluate(el=>getComputedStyle(el).borderTopLeftRadius),'16px');
    assert.equal(await panel.evaluate(el=>getComputedStyle(el).paddingTop),'16px');
    assert.equal(await panel.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(30, 34, 43)');
    assert(await button(p,'Try demo').isDisabled(), 'Unsafe retained recovery blocks demo');
    assert.deepEqual(await diskData(p),original);
    const long=panel.getByText(longFile,{exact:false}).first(); assert(await long.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Long filename wraps without clipping');
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1 && document.documentElement.scrollHeight>innerHeight));
    await button(panel,'Download recovery JSON').scrollIntoViewIfNeeded(); const pending=p.waitForEvent('download'); await button(panel,'Download recovery JSON').click();
    const rescue=await readFile(await (await pending).path(),'utf8'); assert.equal(JSON.parse(rescue).games[0].backlogStatus,'Completed');
    await p.evaluate(()=>window.__fileTest.holdClose=true);
    await button(panel,'Save recovery to new file').click(); await p.waitForFunction(()=>typeof window.__fileTest.releaseClose==='function');
    for(const name of ['Save recovery to new file','Download recovery JSON','Discard recovery copy']) assert(await button(panel,name).isDisabled(), 'Busy recovery action must be disabled');
    await p.evaluate(()=>window.__fileTest.releaseClose()); await waitSaved(p); assert.equal(await savedTargetData(p),rescue); assert.deepEqual(await diskData(p),original);
    await context.close(); done('320x480 dirty recovery: long file name, stacked reachable actions, demo block and exact rescue save-as');
  }
  {
    const {p,context}=await make({width:320,height:480});
    await p.evaluate(()=>localStorage.setItem('__gimerra_test_file__','{"broken":[')); await button(p,'Open existing file').click();
    await p.getByRole('alert').filter({hasText:/Invalid JSON syntax/}).waitFor(); assert.equal(await raw(p),'{"broken":[');
    assert.equal(await button(p,'Add Game').count(),0); assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await button(p,'Create new file').scrollIntoViewIfNeeded(); assert(await button(p,'Create new file').isVisible());
    await context.close(); done('short-screen invalid JSON error preserves original bytes and reachable welcome actions');
  }
  assert.deepEqual(errors,[]); console.log(`Erra welcome: ${scenarios} scenario groups passed, zero page/console/network errors.`);
}finally{await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
