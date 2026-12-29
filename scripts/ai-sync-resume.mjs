import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Buffer } from 'node:buffer';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const server = await preview({preview:{host:'127.0.0.1',port:0}});
const url = server.resolvedUrls.local[0];
const profile = await mkdtemp(join(tmpdir(),'gimerra-ai-resume-'));
const launch = () => chromium.launchPersistentContext(profile, {
  ...(process.env.GIMERRA_CHROME_PATH ? {executablePath:process.env.GIMERRA_CHROME_PATH} : {}),
  viewport:{width:1440,height:900}, acceptDownloads:true,
  args:['--no-sandbox','--disable-dev-shm-usage'],
});
let context = await launch();
let checks=0;
const errors=[];
const dialog = page => page.getByRole('dialog',{name:'AI Sync (Prompt & Merge)'});
const button = (page,name) => page.getByRole('button',{name,exact:true});
function collect(page) {
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
  page.on('request',request=>{if(!request.url().startsWith(url)&&!request.url().startsWith('blob:'))errors.push('External request: '+request.url())});
  return page;
}
const stored = page => page.evaluate(()=>new Promise((resolve,reject)=>{
  const request=window.indexedDB.open('gimerra-working-copy');
  request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{
    const db=request.result, tx=db.transaction('records','readonly'), store=tx.objectStore('records');
    const active=store.get('active'),previous=store.get('previous'),pending=store.get('ai-sync-pending');
    tx.oncomplete=()=>{db.close();resolve({active:active.result,previous:previous.result,pending:pending.result})};
    tx.onabort=()=>{db.close();reject(tx.error)};
  };
}));
const seedPending = (page,value) => page.evaluate(value=>new Promise((resolve,reject)=>{
  const request=window.indexedDB.open('gimerra-working-copy');request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{
    const db=request.result,tx=db.transaction('records','readwrite');
    tx.objectStore('records').put(value);
    tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>{db.close();reject(tx.error)};
  };
}),value);
async function open(page, temporary=false) {
  await page.getByRole('heading',{name:'Overview',exact:true}).waitFor();
  await button(page,'Sync JSON').click();
  await dialog(page).getByText(temporary?/Temporary export only/:/Pending export saved in this browser/).waitFor();
  await dialog(page).locator('pre').waitFor();
}
async function close(page) {
  await dialog(page).getByRole('button',{name:'Cancel',exact:true}).click();
  await dialog(page).waitFor({state:'hidden'});
}
async function download(page) {
  const pending=page.waitForEvent('download');
  await dialog(page).getByRole('button',{name:'Download JSON',exact:true}).click();
  const file=await pending;
  return {raw:await readFile(await file.path(),'utf8'),prompt:await dialog(page).locator('pre').textContent()};
}
async function newExport(page) {
  const first=JSON.parse((await download(page)).raw).aiSync.exportId;
  await dialog(page).getByRole('button',{name:'Start new export',exact:true}).click();
  await dialog(page).locator('pre').waitFor();
  // Wait for the visible real prompt, rather than an arbitrary sleep.
  await page.waitForFunction(first=>{
    const raw=document.querySelector('[data-gimerra-dialog="true"] pre')?.textContent;
    return !!raw && !raw.includes(first);
  },first);
  return download(page);
}
function response(raw) {
  const payload=JSON.parse(raw);
  const playable=payload.games.filter(item=>item.backlogStatus!=='N/A — Software');
  const blankPriority=playable.find(item=>item.playPriority==='');
  const blankExperience=playable.find(item=>item.gameplayExperience==='');
  const blankCategory=playable.find(item=>item.category.length===0);
  if(blankPriority) blankPriority.playPriority='P1 — Must Play';
  else if(blankExperience) blankExperience.gameplayExperience=payload.vocabularies.experiences[0];
  else if(blankCategory) blankCategory.category=[payload.vocabularies.categories[0]];
  else throw new Error('synthetic blank game required');
  return JSON.stringify(payload);
}
async function review(page,raw,expected) {
  await dialog(page).getByRole('tab',{name:/Import & Review/}).click();
  await dialog(page).locator('#ai-sync-json-input').fill(raw);
  await dialog(page).getByRole('button',{name:'Analyze JSON'}).click();
  if(expected) await dialog(page).getByRole('alert').filter({hasText:expected}).waitFor();
  else await dialog(page).getByRole('button',{name:/Apply 1 Approved Fills/}).waitFor();
}
async function replace(page,data) {
  await page.getByRole('button',{name:/Saved in browser/i}).click();
  await page.getByRole('menuitem',{name:'Close / Switch file'}).click();
  const safe=page.getByRole('dialog',{name:'Save before switching?'});
  const gate=page.getByText('Saved working copy available');
  await Promise.race([safe.waitFor(),gate.waitFor()]);
  if(await safe.isVisible()) await safe.getByRole('button',{name:'Keep copy & switch'}).click();
  await gate.waitFor();
  const chooser=page.waitForEvent('filechooser');
  await button(page,'Import JSON copy').click();
  await (await chooser).setFiles({name:'synthetic-replacement.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await page.getByRole('heading',{name:'Overview',exact:true}).waitFor();
  await page.getByRole('button',{name:/Saved in browser/i}).waitFor();
}
try {
  let a=collect(await context.newPage());
  await a.goto(url);
  await button(a,'Load example library').click();
  await a.getByRole('button',{name:/Saved in browser/i}).waitFor();
  const original=await stored(a);
  await a.evaluate(()=>{localStorage.setItem('filmerra:test-sibling','keep');localStorage.setItem('finans:test-sibling','keep')});
  await open(a);
  const first=await download(a), ticket=(await stored(a)).pending;
  await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(url).origin});
  await dialog(a).getByRole('button',{name:'Copy Prompt + JSON'}).click();
  await dialog(a).getByText('Copied',{exact:true}).waitFor();
  const bundle=await a.evaluate(()=>navigator.clipboard.readText());
  assert(bundle.startsWith(first.prompt));
  assert.deepEqual(JSON.parse(bundle.match(/\x60\x60\x60json\n([\s\S]*?)\n\x60\x60\x60$/)[1]),JSON.parse(first.raw));
  assert.deepEqual(Object.keys(ticket).sort(),['fingerprint','id','metadataVersion','session']);
  assert(!/games|Alan Wake|boughtPrice|canonical|prompt/.test(JSON.stringify(ticket)));
  assert.deepEqual((await stored(a)).active,original.active);
  assert.deepEqual((await stored(a)).previous,original.previous);
  await close(a);await open(a);assert.deepEqual(await download(a),first);checks++;
  await close(a);
  for(const theme of ['Light','Dark']) {
    await button(a,'Settings').click();
    await a.getByRole('dialog',{name:'Settings'}).getByRole('button',{name:theme,exact:true}).click();
    await a.keyboard.press('Escape');
    for(const [width,height] of [[1440,900],[390,844],[320,568],[320,480]]) {
      await a.setViewportSize({width,height});await open(a);
      const panel=await dialog(a).boundingBox();
      assert(panel.x>=0&&panel.y>=0&&panel.x+panel.width<=width+1&&panel.y+panel.height<=height+1);
      assert(await dialog(a).evaluate(node=>node.scrollWidth<=node.clientWidth+1));
      const next=dialog(a).getByRole('button',{name:'Next: Import & Review'});
      const footer=await next.boundingBox();
      assert(footer.y+footer.height<=height+1,'Export footer outside short viewport');
      await review(a,response(first.raw));
      const apply=await dialog(a).getByRole('button',{name:/Apply 1 Approved Fills/}).boundingBox();
      assert(apply.y+apply.height<=height+1,'Review footer outside short viewport');
      await close(a);
    }
  }
  await a.setViewportSize({width:1440,height:900}); checks++;
  await a.reload();await open(a);assert.deepEqual(await download(a),first);checks++;
  await close(a);await context.close();
  context=await launch();
  a=collect(await context.newPage());await a.goto(url);await open(a);
  assert.deepEqual(await download(a),first);assert.deepEqual((await stored(a)).pending,ticket);checks++;
  console.log('AI Sync: exact dialog, refresh and persistent profile restart export verified.');

  let b=collect(await context.newPage());await b.goto(url);await open(b);assert.deepEqual(await download(b),first);
  await review(a,response(first.raw));
  const regenerated=await newExport(b);
  assert.notEqual(JSON.parse(regenerated.raw).aiSync.exportId,JSON.parse(first.raw).aiSync.exportId);
  const beforeStale=await stored(b);
  await dialog(a).getByRole('button',{name:/Apply 1 Approved Fills/}).click();
  await dialog(a).getByText(/This response belongs to a different export/).waitFor();
  assert.deepEqual(await stored(a),beforeStale);
  await close(a);await open(a);assert.deepEqual(await download(a),regenerated);checks++;
  await review(a,response(first.raw),/This response belongs to a different export/);
  assert.equal(await dialog(a).getByRole('button',{name:/Apply .* Approved Fills/}).count(),0);checks++;
  await review(a,response(regenerated.raw).replace('"playPriority":','"playPriority":"","playPriority":'),/Duplicate JSON key/);
  await review(a,response(regenerated.raw).replace('"games":','"__proto__":{},"games":'),/Dangerous JSON key/);
  await review(a,'{bad',/property name|Expected|Unexpected/);checks++;
  await review(a,response(regenerated.raw));
  await dialog(a).getByRole('button',{name:/Apply 1 Approved Fills/}).click();
  await a.getByText('Approved AI Sync fills applied.',{exact:true}).waitFor();
  const applied=await stored(a);
  assert.equal(applied.active.data.revision,original.active.data.revision+1);
  assert.equal(applied.pending,undefined);
  assert.equal(applied.active.data.games.find(g=>g.id==='gm_003').playPriority,'P1 — Must Play');
  assert.equal(applied.active.data.games.find(g=>g.id==='gm_003').boughtPrice,original.active.data.games.find(g=>g.id==='gm_003').boughtPrice);
  assert.equal(applied.previous.rawText,original.active.rawText);
  await dialog(b).getByRole('button',{name:'Start new export'}).click();
  await dialog(b).getByText(/library changed since export/i).waitFor();
  assert.deepEqual(await stored(b),applied);
  await b.close();checks++;
  console.log('AI Sync: other-tab regeneration, stale apply, malformed/duplicate response, and approved durable blank fill verified.');

  await open(a);
  const afterApply=await download(a);
  await review(a,response(afterApply.raw));
  b=collect(await context.newPage()); await b.goto(url);
  await b.getByRole('heading',{name:'Overview',exact:true}).waitFor();
  await button(b,'Settings').click();
  await b.locator('#gimerra-currency-select').selectOption('USD');
  await b.keyboard.press('Escape');
  await b.getByRole('button',{name:/Saved in browser/i}).waitFor();
  const newer=await stored(b);
  assert.equal(newer.active.data.revision,applied.active.data.revision+1);
  assert.equal(newer.active.data.settings.currency,'USD');
  assert.equal(newer.pending,undefined);
  await dialog(a).getByRole('button',{name:/Apply 1 Approved Fills/}).click();
  await dialog(a).getByText(/Your library changed since export/i).waitFor();
  assert.deepEqual(await stored(b),newer);
  await b.close(); await close(a);await a.reload();await open(a);
  const beforeReplacement=await download(a);await close(a);checks++;
  const divergent={...newer.active.data,games:newer.active.data.games.map((g,i)=>i===0?{...g,boughtPrice:g.boughtPrice+1}:g)};
  await replace(a,divergent);
  const replaced=await stored(a);
  assert.equal(replaced.active.data.revision,newer.active.data.revision);
  assert.equal(replaced.pending,undefined);
  await open(a);
  const next=await download(a);assert.notEqual(JSON.parse(next.raw).aiSync.exportId,JSON.parse(beforeReplacement.raw).aiSync.exportId);
  await review(a,beforeReplacement.raw,/This response belongs to a different export/);
  assert.equal((await stored(a)).active.rawText,replaced.active.rawText);
  await close(a);
  await replace(a,{...divergent,datasetId:'ds_synthetic_other'});
  await open(a);
  await review(a,next.raw,/dataset ID/);
  await close(a);checks++;
  console.log('AI Sync: same-revision hidden-field divergence and cross-library rejection verified.');

  const clean=await stored(a);
  await seedPending(a,{...clean.pending,metadataVersion:99,privateSnapshot:clean.active.data});
  await open(a);
  const repaired=await download(a);
  assert.equal((await stored(a)).pending.metadataVersion,1);
  assert(!Object.hasOwn((await stored(a)).pending,'privateSnapshot'));
  assert.equal((await stored(a)).active.rawText,clean.active.rawText);
  await close(a);checks++;
  await a.evaluate(()=>{window.savedOpen=window.indexedDB.open;window.indexedDB.open=()=>{throw new DOMException('Synthetic blocked storage','SecurityError')}});
  await open(a,true);
  const temporary=await download(a);
  await close(a);await open(a,true);assert.deepEqual(await download(a),temporary);
  await dialog(a).getByRole('button',{name:'Start new export'}).click();
  await dialog(a).getByText(/pending AI Sync export could not be verified/i).waitFor();
  assert.deepEqual(await download(a),temporary);
  await review(a,response(temporary.raw));
  assert(await dialog(a).getByRole('button',{name:/Apply 1 Approved Fills/}).isDisabled());
  await close(a);
  await a.evaluate(()=>{window.indexedDB.open=window.savedOpen});
  await open(a);
  assert.deepEqual(await download(a),repaired);
  await dialog(a).getByRole('tab',{name:/Import & Review/}).click();
  await a.evaluate(()=>{
    window.originalArrayBuffer=File.prototype.arrayBuffer;
    File.prototype.arrayBuffer=function(){
      if(this.name!=='delayed-response.json')return window.originalArrayBuffer.call(this);
      const file=this;
      return new Promise(resolve=>{window.delayedRead=()=>resolve(window.originalArrayBuffer.call(file))});
    };
  });
  await dialog(a).locator('input[type=file]').setInputFiles({name:'delayed-response.json',mimeType:'application/json',buffer:Buffer.from(response(repaired.raw))});
  await a.waitForFunction(()=>typeof window.delayedRead==='function');
  await close(a);await open(a);
  const afterLate=await newExport(a);
  await a.evaluate(async()=>{window.delayedRead();File.prototype.arrayBuffer=window.originalArrayBuffer;await Promise.resolve()});
  await dialog(a).getByRole('tab',{name:/Import & Review/}).click();
  assert.equal(await dialog(a).locator('#ai-sync-json-input').inputValue(),'');
  assert.equal(await dialog(a).getByRole('button',{name:/Apply .* Approved Fills/}).count(),0);
  await dialog(a).getByRole('tab',{name:/Export & Prompt/}).click();
  assert.deepEqual(await download(a),afterLate);
  await close(a);checks++;
  assert.deepEqual(await a.evaluate(()=>[localStorage.getItem('filmerra:test-sibling'),localStorage.getItem('finans:test-sibling')]),['keep','keep']);
  assert.deepEqual(errors,[]);
  console.log('AI Sync: corrupt/unavailable pending storage, in-memory limitation and sibling isolation verified.');
  console.log(`Resumable AI Sync browser checks passed (${checks} scenario groups, no page/console/network errors).`);
} finally {
  await context.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
  await rm(profile,{recursive:true,force:true});
}
