import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright-core';
import { preview } from 'vite';
import { example, installFileHarness, setFileData, waitSaved } from './file-test-helpers.mjs';
import { installNativeFilePicker, putNativeFile, readNativeFile, readJournal } from './native-file-test-helpers.mjs';
import { measureFramedSelectors, framedSelectIsReadable } from './select-test-helpers.mjs';

// Optional release diagnostic, never pretends a scripted picker is a native OS
// picker. The required Chromium gate remains unchanged except new regressions.
const engines = { chromium, firefox, webkit };
const requested = (process.env.GIMERRA_ENGINES || 'chromium,firefox,webkit').split(',').map(s=>s.trim());
assert(requested.length && requested.every(key=>engines[key]), 'GIMERRA_ENGINES must be a comma-separated list of chromium,firefox,webkit');
const server = await preview({ base:'/gimerra/', preview:{host:'127.0.0.1',port:0} });
const url = server.resolvedUrls.local[0], origin = new URL(url).origin;
const button = (scope,name)=>scope.getByRole('button',{name,exact:true});
const nav = (p,name)=>button(p.locator('nav:visible'),name).click();
const status = p=>p.getByRole('button',{name:/Saved to file/});
const dialog = p=>p.getByRole('dialog',{name:'AI Sync (Prompt & Merge)'});
const title = 'Café 東京 — Portable synthetic game';
const fixture = structuredClone(example);
fixture.games[0] = {...fixture.games[0], name:title, boughtPrice:12.34567, gameStore:'Nintendo Store',myRating:'A — Great'};
const initial = JSON.stringify(fixture,null,2)+'\n';
const field = (p,name)=>p.locator('.gimerra-library-select:visible').getByRole('combobox',{name:`${name}: ${title}`,exact:true});
async function download(p, target){const pending=p.waitForEvent('download');await target.click();return readFile(await(await pending).path(),'utf8');}
async function backup(p){await status(p).click();return download(p,p.getByRole('button',{name:'Download backup JSON',exact:true}));}
async function exportAi(p){await nav(p,'Overview');await button(p,'Sync JSON').click();await dialog(p).getByText(/Pending export saved in this browser/).waitFor();return JSON.parse(await download(p,button(dialog(p),'Download JSON')));}
async function closeAi(p){await button(dialog(p),'Cancel').click();await dialog(p).waitFor({state:'hidden'});}
async function noOverflow(p, label){
  await p.evaluate(()=>document.fonts.ready);
  const bounds=await p.evaluate(()=>({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,body:document.body.scrollWidth}));
  assert(bounds.scroll<=bounds.client+1 && bounds.body<=bounds.client+1, `${label} page overflows: ${JSON.stringify(bounds)}`);
}
async function framedSelectors(scope,label) {
  await scope.locator('.gimerra-framed-select:visible').first().waitFor();
  const measured=await measureFramedSelectors(scope);
  assert(measured.length>0,`${label}: native framed selectors missing`);
  for(const m of measured) assert(framedSelectIsReadable(m),`${label}: invalid select ${JSON.stringify(m)}`);
}
async function visibleLibrary(p){
  await p.getByRole('heading',{name:'Library',exact:true}).waitFor();
  assert.equal(await field(p,'Status').count(),1); assert.equal(await field(p,'Store').count(),1);
  assert.equal(await field(p,'Store').inputValue(),'Nintendo Store');
  const label = await field(p,'Store').evaluate(el=>{
    const wrapper=el.closest('.gimerra-library-select'); const text=wrapper.querySelector('[aria-hidden="true"]');
    return {w:wrapper.getBoundingClientRect().width,sw:text?.scrollWidth,cw:text?.clientWidth,text:text?.textContent};
  });
  assert(label.w>0 && label.text?.includes('Nintendo Store') && label.sw<=label.cw+1, `Store label not visible: ${JSON.stringify(label)}`);
}
async function run(key){
  const browser=await engines[key].launch(key==='chromium'?{...(process.env.GIMERRA_CHROME_PATH?{executablePath:process.env.GIMERRA_CHROME_PATH}:{}),args:['--no-sandbox','--disable-dev-shm-usage']}:{});
  const contexts=[],errors=[];
  async function makePage({width=1440,height=900,theme='light',picker=null}={}){
    const context=await browser.newContext({viewport:{width,height},colorScheme:theme,acceptDownloads:true,reducedMotion:'reduce'});contexts.push(context);
    await context.addInitScript(()=>{window.__maturityCsp=[];document.addEventListener('securitypolicyviolation',e=>window.__maturityCsp.push({directive:e.violatedDirective,blocked:e.blockedURI}));});
    if(picker==='native') await installNativeFilePicker(context);
    if(picker==='native-adapter') await context.addInitScript(()=>{
      // Firefox exposes native OPFS streams, not the external-picker permission
      // interface. Script *only* the test picker and granted permission methods;
      // preserve native read/write/close on the actual OPFS handle.
      const wrap=async(name,create)=>{
        const handle=await (await navigator.storage.getDirectory()).getFileHandle(name,{create});
        return {kind:'file',name:handle.name,queryPermission:async()=> 'granted',requestPermission:async()=> 'granted',getFile:()=>handle.getFile(),createWritable:options=>handle.createWritable(options)};
      };
      window.showOpenFilePicker=async()=>[await wrap('portable-gimerra.json',false)];
      window.showSaveFilePicker=async()=>await wrap('recovery-gimerra.json',true);
    });
    if(picker==='scripted') await installFileHarness(context);
    const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});p.on('request',r=>{if(!r.url().startsWith(origin+'/')&&!r.url().startsWith('blob:'))errors.push('Unexpected outbound request '+r.url());});
    await p.goto(url); await button(p,'Try demo').waitFor();return {context,p};
  }
  async function csp(p){ assert.deepEqual(await p.evaluate(()=>window.__maturityCsp),[]); }
  try {
    const fresh=await makePage({width:320,height:480});
    const capability = await fresh.p.evaluate(async()=>{
      const info={picker:typeof window.showOpenFilePicker==='function'&&typeof window.showSaveFilePicker==='function',opfs:false};
      try{const dir=await navigator.storage.getDirectory();const handle=await dir.getFileHandle('gimerra-capability-test.json',{create:true});const writer=await handle.createWritable();await writer.write('probe');await writer.close();info.opfs=(await(await handle.getFile()).text())==='probe';info.permissionMethod=typeof handle.queryPermission==='function';await dir.removeEntry('gimerra-capability-test.json');}catch(error){info.opfsError=String(error);}
      return info;
    });
    assert.equal(await button(fresh.p,'Open existing file').isDisabled(),!capability.picker);
    assert.equal(await button(fresh.p,'Create new file').isDisabled(),!capability.picker);
    await noOverflow(fresh.p,`${key} welcome 320x480`);
    await button(fresh.p,'Try demo').focus();await fresh.p.keyboard.press('Enter');await fresh.p.getByRole('heading',{name:'Read-only demo',exact:true}).waitFor();
    await nav(fresh.p,'Library');await fresh.p.getByRole('heading',{name:'Library',exact:true}).waitFor();assert.equal(await button(fresh.p,'Add Game').count(),0);
    assert.equal(await fresh.p.locator('.gimerra-library-select select').count(),0);await noOverflow(fresh.p,`${key} demo 320`);
    await button(fresh.p,'Exit demo').click();await button(fresh.p,'Try demo').waitFor();await csp(fresh.p);await fresh.context.close();
    console.log(`${key} ${browser.version()}: actual picker availability=${capability.picker}, actual OPFS read/write=${capability.opfs}, native permission method=${Boolean(capability.permissionMethod)}${capability.opfsError?' ('+capability.opfsError+')':''}; fresh welcome and keyboard read-only demo PASS`);
    // Some WebKit environments cannot create an OPFS writable stream. Record
    // that explicitly; keep actual UI, IDB, downloads and scripted file bytes.
    if(key!=='webkit') assert(capability.opfs,`${key} native file probe did not succeed`);
    if(capability.opfs&&!capability.permissionMethod){
      const unsupported=await makePage({picker:'native'});await putNativeFile(unsupported.p,initial);await button(unsupported.p,'Open existing file').click();
      await unsupported.p.getByRole('alert').filter({hasText:/File write permission cannot be checked/}).waitFor();
      assert.equal(await readNativeFile(unsupported.p),initial);assert.equal(await status(unsupported.p).count(),0);await unsupported.context.close();
      console.log(`PASS ${key}: native OPFS without permission-check interface correctly rejects edit activation`);
    }
    const picker=capability.opfs?(capability.permissionMethod?'native':'native-adapter'):'scripted';
    const put=(p,raw)=>picker!=='scripted'?putNativeFile(p,raw):setFileData(p,raw);
    const read=p=>picker!=='scripted'?readNativeFile(p):p.evaluate(()=>localStorage.getItem('__gimerra_test_file__'));
    async function open(p){await button(p,'Open existing file').click();try{await waitSaved(p);}catch(error){console.error('Open gate:',await p.locator('body').innerText());throw error;}}
    const a=await makePage({picker});await put(a.p,initial);await open(a.p);await nav(a.p,'Library');await visibleLibrary(a.p);
    // Exercise true native control semantics and real production responsive layout.
    for(const width of [1440,1024,768,390,320,1440]){
      await a.p.setViewportSize({width,height:width===320?480:900});
      const desktop=width>=1024;
      await a.p.locator(desktop?'main table:visible':'main article:visible').first().waitFor();
      await visibleLibrary(a.p);await framedSelectors(a.p,`${key} library ${width}`);await button(a.p,desktop?'More filters':'Filters & sort').click();await framedSelectors(a.p,`${key} advanced filters ${width}`);await button(a.p,desktop?'More filters':'Filters & sort').click();assert.equal(await button(a.p.locator('nav:visible'),'Library').getAttribute('aria-current'),'page');await noOverflow(a.p,`${key} library ${width}`);
    }
    await button(a.p,'Settings').click();await a.p.getByRole('region',{name:'Settings'}).waitFor();await button(a.p,'Dark').click();await framedSelectors(a.p.getByRole('region',{name:'Settings'}),`${key} dark settings`);await a.p.keyboard.press('Escape');assert.equal(await a.p.evaluate(()=>document.documentElement.dataset.theme),'dark');
    await button(a.p,`Edit ${title}`).click();const editor=a.p.getByRole('dialog',{name:'Edit Game'});await editor.waitFor();await framedSelectors(editor,`${key} dark editor`);const amount=editor.locator('#game-form-price');await amount.fill('-50');await button(editor,'Save Changes').click();await editor.getByRole('alert').filter({hasText:/valid non-negative/}).waitFor();assert.equal(await read(a.p),initial);await button(editor,'Cancel').last().click();await editor.waitFor({state:'hidden'});
    await field(a.p,'Status').focus();await field(a.p,'Status').selectOption('Completed');await waitSaved(a.p);
    const aSaved=await read(a.p), aData=JSON.parse(aSaved);assert.equal(aData.revision,fixture.revision+1);assert.equal(aData.games[0].backlogStatus,'Completed');assert.equal(aData.games[0].boughtPrice,12.34567);assert.deepEqual(aData.games.slice(1),fixture.games.slice(1));
    const exported=await backup(a.p);assert.equal(exported,aSaved);const ticket=await exportAi(a.p);await closeAi(a.p);
    const beforeNoop=await readJournal(a.p);await nav(a.p,'Library');await button(a.p,`Edit ${title}`).click();await button(editor,'Save Changes').click();await editor.waitFor({state:'hidden'});await waitSaved(a.p);
    assert.equal(await read(a.p),aSaved);assert.deepEqual(await readJournal(a.p),beforeNoop,'Unchanged full editor retains exact file and AI ticket');await csp(a.p);
    await a.p.reload();await button(a.p,'Open existing file').waitFor();await open(a.p);assert.equal(await read(a.p),aSaved);const resumed=await exportAi(a.p);assert.equal(resumed.aiSync.exportId,ticket.aiSync.exportId);await closeAi(a.p);
    console.log(`PASS ${key}: ${picker} file boundary, responsive Library/editor/menu, exact revision/decimal, unchanged form, real backup and AI ticket after reload`);
    const b=await makePage({width:390,height:844,theme:'dark',picker});await put(b.p,exported);await open(b.p);await nav(b.p,'Library');assert.equal(await field(b.p,'Status').inputValue(),'Completed');assert.equal(await read(b.p),exported);assert.equal(await b.p.evaluate(()=>document.documentElement.dataset.theme),'dark');await framedSelectors(b.p,`${key} dark mobile library`);await button(b.p,`Edit ${title}`).click();const mobileEditor=b.p.getByRole('dialog',{name:'Edit Game'});await framedSelectors(mobileEditor,`${key} dark mobile editor`);await button(mobileEditor,'Cancel').last().click();await mobileEditor.waitFor({state:'hidden'});
    assert.equal((await readJournal(b.p))['ai-sync-pending'],undefined);
    const bTicket=await exportAi(b.p);assert.notEqual(bTicket.aiSync.exportId,ticket.aiSync.exportId);
    ticket.games.find(g=>g.playPriority==='').playPriority='P1 — Must Play';await dialog(b.p).getByRole('tab',{name:/Import & Review/}).click();await dialog(b.p).locator('#ai-sync-json-input').fill(JSON.stringify(ticket));await button(dialog(b.p),'Analyze JSON').click();await dialog(b.p).getByRole('alert').filter({hasText:/This response belongs to a different export/}).waitFor();assert.equal(await read(b.p),exported);await closeAi(b.p);
    await nav(b.p,'Library');await field(b.p,'Store').selectOption('GOG');await waitSaved(b.p);const bSaved=await read(b.p);const bData=JSON.parse(bSaved);assert.equal(bData.revision,aData.revision+1);assert.equal(bData.games[0].gameStore,'GOG');assert.equal(bData.games[0].boughtPrice,12.34567);assert.equal(await backup(b.p),bSaved);
    // Explicitly materialize newer bytes in stale profile A. This does not
    // simulate automatic cloud sync or imply safe concurrent remote writes.
    await put(a.p,bSaved);await nav(a.p,'Library');await field(a.p,'Rating').selectOption('C — Bad');const conflict=a.p.getByRole('alert').filter({hasText:'External file conflict detected'});await conflict.waitFor();assert.equal(await read(a.p),bSaved);assert.equal(await status(a.p).count(),0);assert(await field(a.p,'Status').isDisabled());
    const rescued=await download(a.p,button(conflict,'Download recovery JSON'));assert.equal(JSON.parse(rescued).games[0].myRating,'C — Bad');assert.equal(rescued,(await readJournal(a.p)).active.rawText);assert.equal(await read(b.p),bSaved);await csp(a.p);await csp(b.p);
    assert.deepEqual(errors,[]);console.log(`PASS ${key}: isolated profile transfer, distinct AI export rejection, stale external bytes preserved, explicit exact recovery download; no page/CSP/outbound errors`);
  } finally {await Promise.all(contexts.map(c=>c.close()));await browser.close();}
}
try {for(const key of requested) await run(key);console.log(`Cross-engine production QA: ${requested.length} engine(s) passed.`);}finally{await new Promise(resolve=>server.httpServer.close(resolve));}
