// Exercise a genuine earlier artifact at the SAME origin. The old application,
// not a constructed IDB fixture, produces clean and failed-write journals.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, relative, isAbsolute, extname } from 'node:path';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { installFileHarness, openFile, waitSaved, diskData, reopenSavedRecovery, savedTargetData } from './file-test-helpers.mjs';
import { readJournal } from './native-file-test-helpers.mjs';
const oldDir=process.env.GIMERRA_PREVIOUS_DIST;if(!oldDir)throw new Error('Set GIMERRA_PREVIOUS_DIST to genuine previous production dist.');
const oldRoot=resolve(oldDir);const html=await readFile(resolve(oldRoot,'index.html'));const newHtml=await readFile('dist/index.html');assert.notDeepEqual(html,newHtml);
const server=await preview({base:'/gimerra/',preview:{host:'127.0.0.1',port:0}});const url=server.resolvedUrls.local[0];
const browser=await chromium.launch({...(process.env.GIMERRA_CHROME_PATH?{executablePath:process.env.GIMERRA_CHROME_PATH}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
const button=(p,name)=>p.getByRole('button',{name,exact:true});const errors=[];const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.woff':'font/woff','.svg':'image/svg+xml'};
try{
 for(const dirty of [false,true]){
  const c=await browser.newContext({acceptDownloads:true});await installFileHarness(c);let old=true;
  await c.route(new URL(url).origin+'/**',async route=>{if(!old)return route.continue();const path=decodeURIComponent(new URL(route.request().url()).pathname);assert(path.startsWith('/gimerra/'));const file=resolve(oldRoot,path.slice(9)||'index.html');const rel=relative(oldRoot,file);assert(!rel.startsWith('..')&&!isAbsolute(rel));await route.fulfill({path:file,contentType:mime[extname(file)]||'application/octet-stream'});});
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await openFile(p);const disk=await diskData(p);
  if(dirty){await p.evaluate(()=>window.__fileTest.failWrite=true);await button(p,'Add Game').click();await p.locator('#game-form-name').fill('Old-build unsaved 東京');await p.getByRole('dialog').getByRole('button',{name:'Add Game',exact:true}).click();await p.getByText(/Synthetic write failure/).first().waitFor();}
  else {await button(p,'Sync JSON').click();await p.getByText(/Pending export saved in this browser/).waitFor();await p.getByRole('dialog').getByRole('button',{name:'Cancel',exact:true}).click();}
  const before=await readJournal(p);await p.evaluate(()=>localStorage.setItem('finerra:sentinel','keep'));old=false;await p.reload();
  if(dirty){await p.locator('[data-gimerra-data-safety]').waitFor();
   await c.addInitScript(()=>{if(sessionStorage.getItem('__unsupported__')){window.showOpenFilePicker=undefined;window.showSaveFilePicker=undefined;}});await p.evaluate(()=>sessionStorage.setItem('__unsupported__','1'));await p.reload();await p.locator('[data-gimerra-data-safety]').waitFor();
   await button(p,'Keep copy & go back').click();assert(await button(p,'Open existing file').isDisabled());await button(p,'Try demo').click();await button(p,'Exit demo').waitFor();await button(p,'Exit demo').click();assert.deepEqual(await readJournal(p),before,'Unsupported Back/demo never requires discard');await p.evaluate(()=>sessionStorage.removeItem('__unsupported__'));await p.reload();await p.locator('[data-gimerra-data-safety]').waitFor();
   await button(p,'Keep copy & go back').click();await button(p,'Try demo').click();await button(p,'Exit demo').waitFor();await button(p,'Exit demo').click();assert.deepEqual(await readJournal(p),before,'Back and read-only demo preserve recovery');
   await button(p,'Create new file').click();await p.locator('[data-gimerra-data-safety]').waitFor();assert.deepEqual(await readJournal(p),before,'Create routes back without replacing unsaved data');
   await button(p,'Keep copy & go back').click();await button(p,'Open existing file').click();await p.locator('[data-gimerra-data-safety]').waitFor();assert.deepEqual(await readJournal(p),before,'Older disk selection cannot replace unsaved recovery');
   assert.equal(await button(p,'Try demo').count(),0);const pending=p.waitForEvent('download');await button(p,'Download recovery JSON').first().click();const raw=await readFile(await(await pending).path(),'utf8');assert.equal(raw,before.active.rawText);assert.deepEqual(await readJournal(p),before,'Download keeps exact journal/guard');assert(await p.locator('[data-gimerra-data-safety]').isVisible());await button(p,'Save recovery to new file').click();await reopenSavedRecovery(p);assert.equal(await savedTargetData(p),raw);assert.deepEqual(await diskData(p),disk,'Export never overwrites old file');}
  else {await button(p,'Open existing file').waitFor();assert.equal(await p.locator('.erra-welcome-card button').count(),3);assert.deepEqual(await readJournal(p),before,'Clean old-build journal/pending export untouched');await openFile(p);await waitSaved(p);assert.deepEqual(await readJournal(p),before,'Same-file explicit reopen preserves pending AI');}
  assert.equal(await p.evaluate(()=>localStorage.getItem('finerra:sentinel')),'keep');await c.close();console.log(`PASS actual prior main → candidate: ${dirty?'failed-write rescue':'clean file + AI pending'} bytes and guard`);
 }
 assert.deepEqual(errors,[]);console.log('Previous HTML SHA256',createHash('sha256').update(html).digest('hex'));console.log('Candidate HTML SHA256',createHash('sha256').update(newHtml).digest('hex'));
}finally{await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
