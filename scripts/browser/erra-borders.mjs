import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { installFileHarness, openFile, waitSaved, diskData, example } from './file-test-helpers.mjs';
import { measureFramedSelectors, framedSelectIsReadable } from './select-test-helpers.mjs';

const server = await preview({ base: '/gimerra/', preview: { host: '127.0.0.1', port: 0 } });
const browser = await chromium.launch({ ...(process.env.GIMERRA_CHROME_PATH ? { executablePath: process.env.GIMERRA_CHROME_PATH } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const url = server.resolvedUrls.local[0];
const failures = [], errors = [];
let assertions = 0, groups = 0;
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const game = example.games[0].name;
const software = example.games.find(g => g.backlogStatus === 'N/A — Software').name;
const nav = p => p.locator('nav:visible');
const select = (p, field, title = game) => p.locator('.gimerra-library-select:visible').getByRole('combobox', { name: `${field}: ${title}`, exact: true });
let tag = '';
const verify = (condition, detail) => { assertions++; if (!condition) failures.push(`${tag}: ${detail}`); };
const measured = el => el.evaluate(node => {
  const s = getComputedStyle(node);
  return { sides: ['Top','Right','Bottom','Left'].map(side => [s[`border${side}Width`], s[`border${side}Style`], s[`border${side}Color`]]),
    outline: [s.outlineWidth,s.outlineStyle,s.outlineColor,s.outlineOffset], background: s.backgroundColor,
    radius: s.borderTopLeftRadius, opacity: s.opacity, focusVisible: node.matches(':focus-visible') };
});
const palette = theme => theme === 'dark' ? { structure:'rgb(42, 48, 60)', control:'rgb(130, 140, 156)', focus:'rgb(243, 244, 246)' } : { structure:'rgb(230, 232, 236)', control:'rgb(125, 133, 145)', focus:'rgb(17, 17, 17)' };
async function frame(locator, kind, colors, description, radius) {
  const s = await measured(locator);
  verify(s.sides.every(([width,style,color]) => width === '1px' && style === 'solid' && color === colors[kind]), `${description} needs ${kind} frame: ${JSON.stringify(s.sides)}`);
  if (radius) verify(s.radius === radius, `${description} radius ${s.radius} expected ${radius}`);
  return s;
}
async function borderless(locator, description) {
  const s = await measured(locator);
  verify(s.sides.every(([width,style,color]) => width === '0px' || style === 'none' || color === 'rgba(0, 0, 0, 0)' || color === s.background), `${description} has visible outer border: ${JSON.stringify(s.sides)}`);
}
async function keyboardRing(locator, colors, detail) {
  await locator.focus();
  await locator.page().keyboard.press('Tab'); await locator.page().keyboard.press('Shift+Tab');
  verify(await locator.evaluate(el => document.activeElement === el && el.matches(':focus-visible')), `${detail} expected keyboard-visible focus`);
  const s = await measured(locator);
  verify(s.outline[0] === '2px' && s.outline[1] === 'solid' && s.outline[2] === colors.focus && s.outline[3] === '2px', `${detail} keyboard focus ring ${JSON.stringify(s.outline)}`);
}
// Audit boxed interactive elements by their rendered border, not their Tailwind labels.
// Filled actions may reserve a transparent/same-fill edge; unboxed menu/text actions need none.
async function auditControls(scope, colors, detail) {
  const mismatches = await scope.locator('button:visible,input:visible,select:visible,textarea:visible').evaluateAll((nodes, palette) => nodes.flatMap(el => {
    if (el.closest('.gimerra-library-select') || el.closest('.erra-field-group') && el.tagName === 'INPUT') return [];
    const s = getComputedStyle(el);
    const sides = ['Top','Right','Bottom','Left'];
    if (sides.every(side => s[`border${side}Width`] === '0px' || s[`border${side}Style`] === 'none' || s[`border${side}Color`] === s.backgroundColor || s[`border${side}Color`] === 'rgba(0, 0, 0, 0)')) return [];
    if (sides.every(side => s[`border${side}Width`] === '1px' && s[`border${side}Style`] === 'solid' && s[`border${side}Color`] === palette.control)) return [];
    // Existing validation uses a distinct semantic error border; not a neutral role.
    if (el.getAttribute('aria-invalid') === 'true') return [];
    return [{ text: el.getAttribute('aria-label') || el.textContent?.trim() || el.tagName, border:s.borderTop, background:s.backgroundColor }];
  }), colors);
  verify(mismatches.length === 0, `${detail} unexpected interactive edges ${JSON.stringify(mismatches)}`);
  for(const m of await measureFramedSelectors(scope)) verify(framedSelectIsReadable(m),`${detail} unreadable native framed select ${JSON.stringify(m)}`);
}
async function checkNoOverflow(p) {
  verify(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'whole-page horizontal overflow');
}
try {
  for (const theme of process.env.GIMERRA_BORDER_QUICK ? ['light'] : ['light','dark']) for (const width of process.env.GIMERRA_BORDER_QUICK ? [1440] : [320,390,768,1024,1440]) {
    tag = `${width}px ${theme}`;
    const colors = palette(theme);
    const context = await browser.newContext({ viewport:{width,height:900}, colorScheme:theme, reducedMotion:'reduce' });
    await installFileHarness(context, example);
    const p = await context.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await p.goto(url); await button(p,'Open existing file').waitFor(); await p.evaluate(()=>document.fonts.ready);
    await frame(p.locator('main section:visible').first(),'structure',colors,'welcome card');
    await borderless(button(p,'Open existing file'),'welcome primary');
    await frame(button(p,'Create new file'),'control',colors,'welcome secondary');
    await frame(button(p,'Try demo'),'control',colors,'welcome demo');
    await frame(button(p,'Settings'),'control',colors,'welcome settings utility');
    await auditControls(p.locator('main'),colors,'welcome controls');
    await openFile(p);
    await frame(nav(p),'structure',colors,'navigation dock');
    for(const name of ['Overview','Library','Insights']) await borderless(button(nav(p),name),`nav ${name}`);
    const statusButton = p.getByRole('button',{name:/Saved to file/});
    await frame(statusButton,'control',colors,'file utility');
    await frame(button(p,'Hide prices'),'control',colors,'privacy utility');
    await frame(button(p,'Settings'),'control',colors,'settings utility');
    await borderless(button(p,'Add Game'),'brand CTA');
    await frame(p.locator('main section.grid > div').first(),'structure',colors,'overview KPI');
    const overviewSelect = p.locator('main select:visible').first();
    await frame(overviewSelect,'control',colors,'overview status field','12px');
    await auditControls(p.locator('main'),colors,'overview controls');
    await checkNoOverflow(p);
    await statusButton.click();
    const menu=p.getByRole('region',{name:'File actions'});await frame(menu,'structure',colors,'file popover');
    for(const item of await menu.getByRole('button').all()) await borderless(item,'file menu row');
    await p.keyboard.press('Escape');
    await button(p,'Settings').click();
    const settings=p.getByRole('region',{name:'Settings'});await frame(settings,'structure',colors,'settings popover');
    await frame(button(settings,'Light').locator('..'),'structure',colors,'appearance segmented group');
    await frame(button(settings,'English').locator('..'),'structure',colors,'language segmented group');
    for(const name of ['Light','Dark','English','Indonesia']) await borderless(button(settings,name),`segment ${name}`);
    await frame(settings.locator('#gimerra-currency-select'),'control',colors,'currency field','12px');
    await frame(button(settings,'Manage Vocabularies'),'control',colors,'manage vocabularies');
    await auditControls(settings,colors,'settings controls');
    await button(settings,'Manage Vocabularies').click();
    const vocab=p.getByRole('dialog',{name:'Vocabulary Manager'});await vocab.waitFor();
    await frame(vocab,'structure',colors,'vocabulary dialog');
    await auditControls(vocab,colors,'vocabulary controls');
    await p.keyboard.press('Escape');
    await button(nav(p),'Library').click();
    await frame(p.locator('main fieldset:visible').first(),'structure',colors,'filter panel');
    await frame(p.getByRole('combobox',{name:'Status',exact:true}),'control',colors,'status filter','12px');
    await frame(button(p,width>=1024?'More filters':'Filters & sort'),'control',colors,'filter disclosure','12px');
    const structure=width>=1024?p.locator('main section:visible').filter({has:p.locator('table:visible')}):p.locator('main article:visible').first();
    await frame(structure,'structure',colors,'Library table/card');
    for(const field of ['Status','Rating','Store']) await frame(select(p,field).locator('..'),'control',colors,`inline ${field}`,'12px');
    const disabled=select(p,'Rating',software);
    verify(await disabled.isDisabled(),'software rating remains disabled');
    const ds=await frame(disabled.locator('..'),'control',colors,'disabled software field','12px');
    verify(Number(ds.opacity)<1,'disabled field is visually subdued');
    const price=p.getByRole('button',{name:`Price: ${game} —`,exact:false}),edit=button(p,`Edit ${game}`);
    await frame(price,'control',colors,'price action','12px'); await frame(edit,'control',colors,'Edit action','12px');
    verify(await price.locator('svg').count() === 0, 'inline price has no pencil');
    await auditControls(p.locator('main'),colors,'Library controls');
    const status=select(p,'Status');
    const wrapper=status.locator('..');
    await wrapper.hover(); await frame(wrapper,'control',colors,'hovered inline dropdown','12px');
    await status.click(); const pointer=await measured(wrapper);
    verify(pointer.outline[1]==='none'||pointer.outline[0]==='0px',`pointer dropdown must not show thick ring: ${JSON.stringify(pointer.outline)}`);
    await status.selectOption('Completed');await waitSaved(p);
    verify((await diskData(p)).games.find(g=>g.name===game).backlogStatus==='Completed','inline change saved to file');
    verify(await status.evaluate(el=>document.activeElement===el),'focus retained after pointer save');
    const after=await measured(wrapper);verify(after.outline[1]==='none'||after.outline[0]==='0px',`pointer-save focus must not show thick ring: ${JSON.stringify(after.outline)}`);
    await p.keyboard.press('Tab');await p.keyboard.press('Shift+Tab');
    verify(await status.evaluate(el=>document.activeElement===el&&el.matches(':focus-visible')),'native keyboard focus visible');
    const keyboard=await measured(wrapper);verify(keyboard.outline[0]==='2px'&&keyboard.outline[1]==='solid'&&keyboard.outline[2]===colors.focus&&keyboard.outline[3]==='2px',`inline keyboard ring ${JSON.stringify(keyboard.outline)}`);
    await keyboardRing(price,colors,'price'); await keyboardRing(edit,colors,'Edit');
    await edit.click(); const form=p.getByRole('dialog',{name:'Edit Game'});await form.waitFor();
    await frame(form,'structure',colors,'game form dialog');
    await frame(form.locator('#game-form-name'),'control',colors,'game name field','12px');
    await frame(form.locator('#game-form-status'),'control',colors,'game status field','12px');
    if (!await form.locator('.erra-field-group').isVisible()) await form.getByRole('button',{name:/Purchase details/}).click();
    await frame(form.locator('.erra-field-group'),'control',colors,'price field group','12px');
    await auditControls(form,colors,'game form controls');
    await p.keyboard.press('Escape');
    await button(p,'Hide prices').click();verify(await p.getByRole('button',{name:`Price: ${game} —`,exact:false}).count()===0,'privacy mask is non-interactive');
    await button(p,'Show prices').click();
    await button(nav(p),'Insights').click();
    const toggle=p.getByRole('switch'); if(await toggle.getAttribute('aria-checked')==='true') await toggle.click();
    await frame(toggle,'control',colors,'inactive insights switch');
    await toggle.click();await borderless(toggle,'active insights switch');
    await auditControls(p.locator('main'),colors,'Insights controls');
    await checkNoOverflow(p);
    await p.getByRole('button',{name:/Saved to file/}).click();await p.getByRole('button',{name:/AI Sync/}).click();
    const ai=p.getByRole('dialog',{name:'AI Sync (Prompt & Merge)'});await ai.waitFor();
    await frame(ai,'structure',colors,'AI Sync dialog');await auditControls(ai,colors,'AI Sync controls');
    await p.keyboard.press('Escape');
    if(width===320&&theme==='light') {
      await button(nav(p),'Library').click();await p.emulateMedia({forcedColors:'active'});
      const native=p.locator('.gimerra-framed-select:visible').first();
      verify(await native.evaluate(el=>getComputedStyle(el.querySelector('select')).appearance==='auto'&&getComputedStyle(el.querySelector('svg')).display==='none'),'forced colors keeps native system dropdown arrow');
    }
    await context.close();groups++;console.log(`Checked ${tag}`);
  }
  assert.deepEqual(errors,[]);
  if(failures.length) {console.error(failures.slice(0,40).join('\n'));console.error(`${failures.length} inconsistent role boundaries out of ${assertions} checks`);}
  assert.equal(failures.length,0,'Erra border roles must be consistent');
  console.log(`Erra border roles: ${groups} scenarios, ${assertions} checks passed.`);
} finally { if (failures.length) console.error('Observed role mismatches:', failures.slice(0,40).join('\n')); await browser.close(); await new Promise(resolve=>server.httpServer.close(resolve)); }
