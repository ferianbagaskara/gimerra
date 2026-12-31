import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { example, installFileHarness, openFile, waitSaved, diskData, savedTargetData, setFileData } from './file-test-helpers.mjs';
import { sampleSelectionContrast } from './contrast-test-helpers.mjs';

// CI uses native browser assertions with no extra runtime or downloaded QA JS.
// Optional local audit uses an exact, separately supplied axe-core 4.14.1 file.
const axeSource=process.env.AXE_CORE_PATH ? await readFile(process.env.AXE_CORE_PATH,'utf8') : null;
if(axeSource) assert.equal(createHash('sha256').update(axeSource).digest('hex'),'29348999450cdf2849a8e70b7912fc2da85a849da39c0d0d5394f51d4a9ed95c','Use the exact independently acquired axe-core 4.14.1 minified audit file');
const server=await preview({base:'/gimerra/',preview:{host:'127.0.0.1',port:0}}),url=server.resolvedUrls.local[0];
const browser=await chromium.launch({...(process.env.GIMERRA_CHROME_PATH?{executablePath:process.env.GIMERRA_CHROME_PATH}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
const contexts=[], errors=[], auditIncomplete=[];
let checks=0, scans=0;
const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const fileButton=p=>p.locator('header button[aria-controls="gimerra-file-actions"]');
const filePanel=p=>p.getByRole('region',{name:'File actions',exact:true});
const settings=p=>button(p,'Settings');
const settingsPanel=p=>p.getByRole('region',{name:'Settings',exact:true});
const status=p=>p.locator('[data-gimerra-file-status]');
const nav=(p,name)=>button(p.locator('nav:visible'),name).click();
const main=p=>p.locator('main#gimerra-main-content');
const title=example.games[0].name;
const price=p=>p.getByRole('button',{name:`Price: ${title} —`,exact:false});
const priceInput=p=>p.getByRole('textbox',{name:`Price: ${title}`,exact:true});
const raw=p=>p.evaluate(()=>localStorage.getItem('__gimerra_test_file__'));
const active=locator=>locator.evaluate(el=>el===document.activeElement);
const log=msg=>{checks++;console.log('PASS',msg);};
async function scan(p,label){
  if(!axeSource)return;
  await p.evaluate(()=>document.fonts.ready);await p.evaluate(axeSource);
  const result=await p.evaluate(()=>window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}}));
  assert.equal(result.testEngine.version,'4.14.1');scans++;
  assert.deepEqual(result.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})),[],`${label} axe violations`);
  for(const v of result.incomplete) auditIncomplete.push({state:label,rule:v.id,nodes:v.nodes.map(n=>n.target)});
  console.log('AXE PASS',label,`(${result.incomplete.reduce((n,v)=>n+v.nodes.length,0)} manual-review nodes)`);
}
async function make({width=320,height=480,theme='light',supported=true,normalMotion=false}={}){
  const c=await browser.newContext({viewport:{width,height},colorScheme:theme,acceptDownloads:true,reducedMotion:normalMotion?'no-preference':'reduce'});contexts.push(c);
  if(supported) await installFileHarness(c);else await c.addInitScript(()=>{window.showOpenFilePicker=undefined;window.showSaveFilePicker=undefined;});
  await c.addInitScript(()=>{window.__a11yCsp=[];document.addEventListener('securitypolicyviolation',e=>window.__a11yCsp.push(e.violatedDirective));});
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});p.on('request',r=>{if(!r.url().startsWith(new URL(url).origin+'/')&&!r.url().startsWith('blob:'))errors.push(`Unexpected request: ${r.url()}`);});
  await p.goto(url);await button(p,'Try demo').waitFor();return {p,c};
}
async function noOverflow(p,detail){assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${detail} horizontal page overflow`);}
async function coherentTabs(panel){
  const selected=panel.getByRole('tab',{selected:true});assert.equal(await selected.count(),1);assert.equal(await selected.getAttribute('tabindex'),'0');
  const id=await selected.getAttribute('aria-controls'), tabId=await selected.getAttribute('id');const target=panel.locator(`#${id}`);
  assert(await target.isVisible());assert.equal(await target.getAttribute('role'),'tabpanel');assert.equal(await target.getAttribute('aria-labelledby'),tabId);
  for(const tab of await panel.getByRole('tab',{selected:false}).all()){
    assert.equal(await tab.getAttribute('tabindex'),'-1');const target=panel.locator(`#${await tab.getAttribute('aria-controls')}`);assert.equal(await target.getAttribute('role'),'tabpanel');assert(!(await target.isVisible()));
  }
  return selected;
}
async function keyOpen(trigger,panel){
  await trigger.focus();await trigger.press('Enter');await panel.waitFor();assert(await active(trigger),'Disclosure keyboard open retains opener focus');
  assert.equal(await trigger.getAttribute('aria-expanded'),'true');assert.equal(await trigger.getAttribute('aria-controls'),await panel.getAttribute('id'));
}
async function keyClose(p,trigger,panel){await p.keyboard.press('Escape');await panel.waitFor({state:'hidden'});assert(await active(trigger),'Escape restores disclosure opener focus');assert.equal(await trigger.getAttribute('aria-expanded'),'false');}
async function modalTabLoop(p,dialog){
  // Test real keyboard traversal; focus must never reach background controls.
  for(let i=0;i<12;i++){await p.keyboard.press('Tab');assert(await dialog.evaluate(el=>el.contains(document.activeElement)),'Modal Tab escapes dialog');}
  for(let i=0;i<4;i++){await p.keyboard.press('Shift+Tab');assert(await dialog.evaluate(el=>el.contains(document.activeElement)),'Modal Shift+Tab escapes dialog');}
}
async function focusDock(p){
  // At a short viewport, check actual Tab scrolling/focus vs fixed mobile dock.
  // No synthetic scrolling or forced focusing of each control.
  await main(p).focus();let count=0;
  for(let i=0;i<28;i++){
    await p.keyboard.press('Tab');const info=await p.evaluate(()=>{
      const f=document.activeElement,d=[...document.querySelectorAll('nav')].find(el=>el.getBoundingClientRect().height>0);
      if(!d||!f||f===document.body||d.contains(f)||!document.querySelector('main')?.contains(f))return null;
      const a=f.getBoundingClientRect(),b=d.getBoundingClientRect();
      return {name:f.getAttribute('aria-label')||f.textContent.trim().slice(0,30),obscured:a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top,visible:a.bottom>0&&a.top<innerHeight};
    });if(info){count++;assert(info.visible&&!info.obscured,`Keyboard focus obscured by dock: ${JSON.stringify(info)}`);}
  }assert(count>=10,'Actually traversed Library controls on short screen');
}
try{
  for(const [width,height,theme] of [[320,480,'light'],[390,844,'dark'],[720,450,'light'],[1024,900,'dark'],[1440,900,'light']]){
    const {p,c}=await make({width,height,theme});const detail=`${width}x${height} ${theme}`;
    const skip=p.getByRole('link',{name:'Skip to main content',exact:true});await p.keyboard.press('Tab');assert(await active(skip));const box=await skip.boundingBox();assert(box.y>=0&&box.y+box.height<=height+1);const initialUrl=p.url();await skip.press('Enter');assert(await active(main(p)));assert.equal(p.url(),initialUrl);await noOverflow(p,detail);
    await p.getByText('Open an existing JSON file or create a new one.',{exact:true}).waitFor();await scan(p,`welcome ${detail}`);
    await keyOpen(settings(p),settingsPanel(p));await p.keyboard.press('Tab');assert(await active(button(settingsPanel(p),'Light')));await p.keyboard.press('Shift+Tab');assert(await active(settings(p)));await scan(p,`welcome settings ${detail}`);
    if(width===320){await button(settingsPanel(p),'Indonesia').click();assert.equal(await p.evaluate(()=>document.documentElement.lang),'id');await p.getByRole('heading',{name:'Pustaka game Anda'}).waitFor();await button(p,'English').click();assert.equal(await p.evaluate(()=>document.documentElement.lang),'en');}
    await keyClose(p,settings(p),settingsPanel(p));
    if(width===1440){await settings(p).click();await p.evaluate(()=>window.__fileTest.openCancelled=true);await button(p,'Open existing file').click();await settingsPanel(p).waitFor({state:'hidden'});assert(await active(button(p,'Open existing file')),'Outside click does not steal focus to Settings');await p.evaluate(()=>window.__fileTest.openCancelled=false);}
    if(width===320){await button(p,'Try demo').click();await p.getByRole('heading',{name:'Read-only demo'}).waitFor();await scan(p,'demo overview');await button(p,'Settings').click();await button(p,'Indonesia').click();await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>document.documentElement.lang),'id');await button(p,'Keluar dari demo').click();await button(p,'Try demo').waitFor();assert.equal(await p.evaluate(()=>document.documentElement.lang),'en');assert(await active(button(p,'Try demo')));}
    await openFile(p,example);assert(await active(main(p)),'Successful explicit Open focuses live main');assert.equal(await p.evaluate(()=>scrollY),0,'Main focus on file transition leaves shared header geometry at top');assert.match(await status(p).innerText(),/Saved to file/);await scan(p,`live Overview ${detail}`);
    await keyOpen(fileButton(p),filePanel(p));await p.keyboard.press('Tab');assert(await active(button(filePanel(p),'Download backup JSON')));await p.keyboard.press('Shift+Tab');assert(await active(fileButton(p)));await scan(p,`file disclosure ${detail}`);await keyClose(p,fileButton(p),filePanel(p));
    await keyOpen(fileButton(p),filePanel(p));await button(filePanel(p),'Close / Switch file').focus();await p.keyboard.press('Tab');await filePanel(p).waitFor({state:'hidden'});assert(await active(button(p,'Hide prices')));await p.keyboard.press('Escape');assert(await active(button(p,'Hide prices')),'Escape outside closed disclosure does not steal focus');
    await keyOpen(settings(p),settingsPanel(p));await button(settingsPanel(p),'Manage Vocabularies').focus();await p.keyboard.press('Tab');await settingsPanel(p).waitFor({state:'hidden'});assert(await active(button(p,'Add Game')));await p.keyboard.press('Escape');assert(await active(button(p,'Add Game')));
    await keyOpen(fileButton(p),filePanel(p));await p.keyboard.press('Tab');const dl=p.waitForEvent('download');await p.keyboard.press('Enter');const downloaded=await readFile(await(await dl).path(),'utf8');assert.equal(downloaded,await raw(p));assert(await active(fileButton(p)),'Keyboard download returns opener focus');
    await keyOpen(settings(p),settingsPanel(p));await scan(p,`live settings ${detail}`);await button(settingsPanel(p),'Manage Vocabularies').focus();await p.keyboard.press('Enter');const vocab=p.getByRole('dialog',{name:'Vocabulary Manager'});await vocab.waitFor();const first=await coherentTabs(vocab);await first.focus();await p.keyboard.press('ArrowRight');assert.match(await (await coherentTabs(vocab)).innerText(),/Experiences/);assert(await active(await coherentTabs(vocab)));await p.keyboard.press('End');assert.match(await (await coherentTabs(vocab)).innerText(),/Categories/);await p.keyboard.press('Home');assert.match(await (await coherentTabs(vocab)).innerText(),/Stores/);if(width<1024)assert((await (await coherentTabs(vocab)).boundingBox()).height>=44);await scan(p,`vocabulary tabs ${detail}`);await modalTabLoop(p,vocab);await p.keyboard.press('Escape');await vocab.waitFor({state:'hidden'});assert(await active(settings(p)),'Vocabulary close restores settings trigger');
    await nav(p,'Library');await p.getByRole('heading',{name:'Library',exact:true}).waitFor();await noOverflow(p,detail);await scan(p,`Library ${detail}`);
    const amount=await price(p).innerText();assert((await price(p).getAttribute('aria-label')).includes(amount),'Visible price is part of accessible name');
    await price(p).focus();await p.keyboard.press('Enter');assert(await active(priceInput(p)));await p.keyboard.press('Escape');await p.waitForFunction(()=>document.activeElement?.tagName==='BUTTON'&&document.activeElement.dataset.gimerraControlKey==='price');assert(await active(price(p)));await button(p,'Hide prices').click();assert.equal(await price(p).count(),0);const masked=await p.locator(`[data-library-game-id="${example.games[0].id}"]:visible`).ariaSnapshot();assert(!masked.includes(amount),'Private price is absent from accessibility tree');await button(p,'Show prices').click();
    if(width===320)await focusDock(p);
    await button(p,`Edit ${title}`).focus();await p.keyboard.press('Enter');const editor=p.getByRole('dialog',{name:'Edit Game'});await editor.waitFor();assert(await active(editor.locator('#game-form-name')));await scan(p,`game editor ${detail}`);await modalTabLoop(p,editor);await p.keyboard.press('Escape');await editor.waitFor({state:'hidden'});assert(await active(button(p,`Edit ${title}`)));
    await nav(p,'Insights');await scan(p,`Insights ${detail}`);await nav(p,'Overview');await button(p,'Sync JSON').focus();await p.keyboard.press('Enter');const ai=p.getByRole('dialog',{name:'AI Sync (Prompt & Merge)'});await ai.getByText(/Pending export saved in this browser/).waitFor();const exportTab=await coherentTabs(ai);await exportTab.focus();await p.keyboard.press('ArrowRight');assert.match(await (await coherentTabs(ai)).innerText(),/Import & Review/);await p.keyboard.press('Shift+Tab');assert(await ai.evaluate(el=>el.contains(document.activeElement)&&document.activeElement.getAttribute('tabindex')!=='-1'),'Roving tab selection does not escape dialog on reverse Tab');await p.keyboard.press('Tab');assert(await active(await coherentTabs(ai)));await scan(p,`AI import ${detail}`);await p.keyboard.press('Home');assert.match(await (await coherentTabs(ai)).innerText(),/Export/);const prompt=ai.getByRole('region',{name:'Prompt preview'});let reached=false;for(let i=0;i<12;i++){await p.keyboard.press('Tab');if(await active(prompt)){reached=true;break;}}assert(reached,'Scroll region reached through native Tab sequence');await prompt.press('PageDown');await p.waitForFunction(()=>document.querySelector('pre[role=region]')?.scrollTop>0);await scan(p,`AI prompt ${detail}`);await p.keyboard.press('Escape');await ai.waitFor({state:'hidden'});assert(await active(button(p,'Sync JSON')));
    if(width===320){await nav(p,'Library');const original=await raw(p);await price(p).focus();await p.keyboard.press('Enter');await priceInput(p).fill('23,50');const savedSymbol=await p.locator('[data-file-state="saved"]').innerHTML();await p.evaluate(()=>window.__fileTest.holdWrite=true);await priceInput(p).press('Enter');await p.waitForFunction(()=>!!window.__fileTest.releaseWrite);assert.match(await status(p).innerText(),/Saving/);const saving=p.locator('[data-file-state="saving"]');assert(await saving.isVisible());assert.notEqual(await saving.innerHTML(),savedSymbol,'Different shapes, not only colors, identify saving vs saved');assert.equal(await raw(p),original);await p.evaluate(()=>window.__fileTest.releaseWrite());await waitSaved(p);await p.waitForFunction(()=>document.activeElement?.dataset.gimerraControlKey==='price');assert.match(await status(p).innerText(),/Saved to file/);assert(await p.locator('[data-file-state="saved"]').isVisible());assert.equal((await diskData(p)).games[0].boughtPrice,23.5);}
    await keyOpen(fileButton(p),filePanel(p));await button(filePanel(p),'Close / Switch file').click();await button(p,'Open existing file').waitFor();assert(await active(main(p)),'Explicit switch focuses welcome main');await scan(p,`retained file ${detail}`);assert.equal(await p.evaluate(()=>window.__a11yCsp.length),0);await c.close();log(`${detail}: skip/disclosures, focus, tabs, price privacy, file controls and reflow`);
  }
  {
    const {p,c}=await make();await button(p,'Create new file').click();await waitSaved(p);assert(await active(main(p)));const empty=JSON.parse(await savedTargetData(p));assert.equal(empty.games.length,0);assert.equal(await button(p,'Sync JSON').count(),0);await button(p,'Add your first game').waitFor();await scan(p,'new empty Overview');await button(p,'Add your first game').click();const editor=p.getByRole('dialog',{name:'Add Game'});await editor.waitFor();assert(await active(editor.locator('#game-form-name')));await p.keyboard.press('Escape');assert.equal(JSON.parse(await savedTargetData(p)).games.length,0);await nav(p,'Library');await button(p,'Add your first game').waitFor();await c.close();log('First-time Create uses real writable empty JSON and clear shared Add guidance; cancel never mutates');
  }
  {
    const {p,c}=await make({supported:false,theme:'dark'});for(const name of ['Open existing file','Create new file']){const item=button(p,name);assert(await item.isDisabled());const explanation=p.locator(`#${await item.getAttribute('aria-describedby')}`);assert(await explanation.isVisible());assert.match(await explanation.innerText(),/direct file access/);}await scan(p,'unsupported-picker welcome');await button(p,'Try demo').click();await p.getByRole('heading',{name:'Read-only demo'}).waitFor();await c.close();log('Unsupported file access has associated visible reason and safe read-only demo');
  }
  {
    const {p,c}=await make();const original='{invalid JSON';await setFileData(p,original);await button(p,'Open existing file').click();const error=p.getByRole('alert').filter({hasText:/Invalid JSON syntax/});await error.waitFor();assert.equal(await raw(p),original);assert.equal(await fileButton(p).count(),0);await scan(p,'invalid-file recovery');assert(await button(p,'Open existing file').isEnabled());assert(await button(p,'Create new file').isEnabled());await noOverflow(p,'malformed file welcome');await c.close();log('Malformed JSON alert leaves original file exact and recovery/open actions reachable, no writable fallback');
  }
  {
    const {p,c}=await make({theme:'dark'});await openFile(p,example);const original=await raw(p);await nav(p,'Library');await p.evaluate(()=>window.__fileTest.failWrite=true);
    await p.getByRole('combobox',{name:`Status: ${title}`,exact:true}).selectOption('Completed');await p.waitForFunction(()=>document.querySelector('[data-file-state="unsaved"]')!==null);assert.match(await status(p).innerText(),/Unsaved changes/);assert.equal(await raw(p),original);assert(await button(p,'Add Game').isDisabled());await scan(p,'failed-write status/recovery');
    await keyOpen(fileButton(p),filePanel(p));await button(filePanel(p),'Close / Switch file').click();const warning=p.getByRole('dialog',{name:'Save before switching?'});await warning.waitFor();await scan(p,'safe-close recovery dialog');await p.keyboard.press('Escape');await warning.waitFor({state:'hidden'});assert(await active(fileButton(p)));
    await keyOpen(fileButton(p),filePanel(p));await button(filePanel(p),'Close / Switch file').click();await button(warning,'Keep recovery & switch').click();await p.locator('[data-gimerra-data-safety]').waitFor();assert(await active(main(p)));await p.getByText('Recovery copy available',{exact:true}).waitFor();assert.equal(await button(p,'Try demo').count(),0);assert.equal(await raw(p),original);await scan(p,'dirty retained recovery gate');const pending=p.waitForEvent('download');await button(p,'Download recovery JSON').click();const rescued=JSON.parse(await readFile(await(await pending).path(),'utf8'));assert.equal(rescued.games[0].backlogStatus,'Completed');assert.equal(await raw(p),original);await c.close();log('Failed-write warning, recovery dialog cancel/return focus and exact retained-candidate download; no overwritten source');
  }
  // Static contrast checks cannot catch crossing foreground/background colors
  // during a 150 ms active-state tween. Sample real frames for both motion preferences.
  for(const normalMotion of [true,false])for(const theme of ['light','dark']){
    const motion=normalMotion?'normal motion':'reduced motion';
    const {p,c}=await make({width:390,height:844,theme,normalMotion});await openFile(p,example);
    const check=async(kind,target,group=null)=>{const frames=await sampleSelectionContrast(target,group);assert(frames.length>=5,`${kind} must sample actual frames`);const worst=frames.reduce((a,b)=>a.ratio<b.ratio?a:b);assert(worst.ratio>=4.5,`${theme} ${motion} ${kind} transient contrast ${JSON.stringify(worst)}`);console.log(`FRAME PASS ${theme} ${motion} ${kind}: min ${worst.ratio.toFixed(2)}:1 (${frames.length} samples)`);};
    await check('mobile navigation',button(p.locator('nav:visible'),'Library'),'nav');await main(p).focus();await p.setViewportSize({width:1440,height:900});await check('desktop navigation',button(p.locator('nav:visible'),'Overview'),'nav');
    await button(p,'Settings').click();await check('language selection',button(p,'Indonesia'),'.grid-cols-2');await button(p,'English').click();await button(p,'Manage Vocabularies').click();const v=p.getByRole('dialog',{name:'Vocabulary Manager'});await v.waitFor();await check('shared segmented tabs',v.getByRole('tab',{name:/Experiences/}),'[role=tablist]');await p.keyboard.press('Escape');
    await nav(p,'Library');await p.locator('button[aria-controls="library-more-filters"]').click();const filter=p.locator('main button[aria-pressed]').first();await check('filter selection',filter);await filter.click();await button(p,`Edit ${title}`).click();const editor=p.getByRole('dialog',{name:'Edit Game'});await editor.waitFor();await check('category selection',editor.locator('button[aria-pressed=false]').first());await p.keyboard.press('Escape');await nav(p,'Insights');await check('insights switch',p.getByRole('switch'));await c.close();log(`${theme}: instantaneous accessible selection colors throughout ${motion} frames`);
  }
  assert.deepEqual(errors,[]);console.log(`Accessibility native production gate: ${checks} groups passed.`);
  if(axeSource)console.log('Axe external audit:',JSON.stringify({version:'4.14.1',scans,violations:0,incomplete:auditIncomplete}));
}finally{await Promise.all(contexts.map(c=>c.close()));await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
