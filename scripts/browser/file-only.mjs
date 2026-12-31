import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { reopenSavedRecovery, installFileHarness, openFile, waitSaved, diskData, savedTargetData } from './file-test-helpers.mjs';

const server = await preview({preview:{host:'127.0.0.1',port:0}});
const url=server.resolvedUrls.local[0];
const browser=await chromium.launch({...(process.env.GIMERRA_CHROME_PATH?{executablePath:process.env.GIMERRA_CHROME_PATH}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
let checks=0;
const errors=[];
const button=(p,name)=>p.getByRole('button',{name,exact:true});
async function makePage(){
 const context=await browser.newContext({acceptDownloads:true});await installFileHarness(context);
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await button(page,'Open existing file').waitFor();return {context,page};
}
async function add(p,name){
 await button(p,'Add Game').click();await p.locator('#game-form-name').fill(name);
 await p.getByRole('dialog',{name:'Add Game'}).getByRole('button',{name:'Add Game',exact:true}).click();
}
const active=p=>p.evaluate(()=>new Promise((resolve,reject)=>{const req=indexedDB.open('gimerra-working-copy');req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction('records');const r=tx.objectStore('records').get('active');tx.oncomplete=()=>{db.close();resolve(r.result)}}}));
try {
 // Cancellation never creates a browser-only session. Nonempty targets remain intact.
 {
 const {context,page:p}=await makePage();
 await p.evaluate(()=>{window.__fileTest.openCancelled=true;window.__fileTest.saveCancelled=true});
 await button(p,'Open existing file').click();await button(p,'Create new file').click();
 assert.equal(await button(p,'Add Game').count(),0);assert.equal(await active(p),undefined);
 await p.evaluate(()=>{window.__fileTest.saveCancelled=false;window.__fileTest.newContent=' ';});
 await button(p,'Create new file').click();await p.getByText(/not empty|non-empty|already contains/i).waitFor();
 assert.equal(await savedTargetData(p),' ');assert.equal(await active(p),undefined);
 await p.evaluate(()=>{window.__fileTest.newContent='';});
 await button(p,'Create new file').click();await waitSaved(p);
 await add(p,'Created in actual file');await waitSaved(p);
 assert.equal(JSON.parse(await savedTargetData(p)).games[0].name,'Created in actual file');
 await context.close();checks++;console.log(`File-only group ${checks} passed`);
 }
 // Permission denial on entry does not admit an editable browser copy.
 {
 const {context,page:p}=await makePage();await p.evaluate(()=>window.__fileTest.permission='denied');
 await button(p,'Open existing file').click();await p.getByText(/permission.*denied/i).waitFor();
 assert.equal(await button(p,'Add Game').count(),0);assert.equal(await active(p),undefined);
 await context.close();checks++;console.log(`File-only group ${checks} passed`);
 }
 // Failures after editing must pause edits and preserve download recovery, never claim saved.
 for(const fault of ['failWrite','failClose','corruptClose']){
 const {context,page:p}=await makePage();await openFile(p);const before=await diskData(p);
 await p.evaluate(fault=>window.__fileTest[fault]=true,fault);
 await add(p,`Recovery ${fault}`);
 await p.getByText(fault==='corruptClose'?/Disk write verification failed/:/Synthetic .* failure/).waitFor();
 assert.equal(await p.getByRole('button',{name:/Saved to file/}).count(),0);
 assert(await button(p,'Add Game').isDisabled());
 const recovery=await active(p);assert.equal(recovery.data.games.length,before.games.length+1);
 if(fault!=='corruptClose')assert.deepEqual(await diskData(p),before,'Failed close must not overwrite original');
 await p.reload();await p.getByText('Recovery copy available',{exact:true}).waitFor();
 assert.equal(await button(p,'Add Game').count(),0);
 const pending=p.waitForEvent('download');
 await p.getByRole('button',{name:'Download recovery JSON',exact:true}).first().click();
 const downloaded=await pending;const raw=await readFile(await downloaded.path(),'utf8');
 assert(JSON.parse(raw).games.some(g=>g.name===`Recovery ${fault}`));
 await button(p,'Save recovery to new file').click();await reopenSavedRecovery(p);
 const saved=await savedTargetData(p);assert.equal(saved,raw,'Recovery save-as preserves exact downloadable bytes');
 assert(JSON.parse(saved).games.some(g=>g.name===`Recovery ${fault}`));
 await context.close();checks++;console.log(`File-only group ${checks} passed`);
 }
 // The file or its write permission may change during the awaited activation transaction.
 for(const change of ['contents','permission']){
 const {context,page:p}=await makePage();const original=await diskData(p);
 await p.evaluate(change=>{
   const handle=window.__fileTestHandle;
   if(change==='contents'){
     const read=handle.getFile;let reads=0;
     handle.getFile=async()=>{if(++reads===2)localStorage.setItem('__gimerra_test_file__','{"external":"newer"}');return read()};
   }else{
     let checks=0;handle.queryPermission=async()=>++checks===1?'granted':'denied';
   }
 },change);
 await button(p,'Open existing file').click();
 await p.getByText(change==='contents'?/modified outside Gimerra/:/permission.*denied/i).waitFor();
 await p.getByText('Recovery copy available',{exact:true}).waitFor();
 assert.equal(await button(p,'Add Game').count(),0);
 assert.equal(await p.getByRole('button',{name:/Saved to file/}).count(),0);
 assert.deepEqual((await active(p)).data,original,'Opening snapshot is preserved for recovery rather than admitted as saved');
 assert.equal(await p.evaluate(()=>window.__fileTest.writes),0);
 if(change==='contents')assert.deepEqual(await diskData(p),{external:'newer'});
 else assert.deepEqual(await diskData(p),original);
 assert.equal((await active(p)).meta.hasUnsavedDiskChanges,true,'Activation remains unverified after failure');
 await p.reload();await p.locator('[data-gimerra-data-safety]').waitFor();
 assert.equal(await button(p,'Add Game').count(),0,'Failed activation stays protected after refresh');
 await context.close();checks++;console.log(`File-only group ${checks} passed`);
 }
 // Another tab replacing the recovery journal while bytes are staged must stop before close.
 {
 const {context,page:p}=await makePage();await openFile(p);const original=await diskData(p);
 await p.evaluate(()=>window.__fileTest.holdWrite=true);await add(p,'Staged owner edit');
 await p.waitForFunction(()=>typeof window.__fileTest.releaseWrite==='function');
 const other=await context.newPage();await other.goto(url);
 const replacement=await other.evaluate(()=>new Promise((resolve,reject)=>{
   const req=indexedDB.open('gimerra-working-copy');req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{const db=req.result,tx=db.transaction('records','readwrite'),store=tx.objectStore('records');let next;
    const read=store.get('active');read.onsuccess=()=>{const old=read.result;const data={...old.data,datasetId:'ds_other_tab_replaced',games:[]};next={...old,version:old.version+1,data,rawText:JSON.stringify(data)};store.put(next)};
    tx.oncomplete=()=>{db.close();resolve(next)};tx.onabort=()=>{db.close();reject(tx.error)};
   };
 }));
 await p.evaluate(()=>window.__fileTest.releaseWrite());
 await p.getByText(/Recovery ownership changed before the file commit/).waitFor();
 assert.deepEqual(await diskData(p),original,'Stale staged write never closes over original file');
 assert.deepEqual(await active(other),replacement,'Newer recovery journal stays untouched');
 assert(await button(p,'Add Game').isDisabled());
 assert.equal(await p.getByRole('button',{name:/Saved to file/}).count(),0);
 await context.close();checks++;console.log(`File-only group ${checks} passed`);
 }
 // Discarding the displayed corrupt document must never retire another tab's newer records.
 for(const newer of [false,true]){
 const {context,page:p}=await makePage();await openFile(p);
 await add(p,'Verified newer snapshot');await waitSaved(p);
 const original=await diskData(p);
 await button(p,'Sync JSON').click();
 await p.getByRole('dialog',{name:'AI Sync (Prompt & Merge)'}).getByText(/Pending export saved in this browser/).waitFor();
 await p.getByRole('dialog',{name:'AI Sync (Prompt & Merge)'}).getByRole('button',{name:'Cancel',exact:true}).click();
 const readRecords=page=>page.evaluate(()=>new Promise((resolve,reject)=>{
   const req=indexedDB.open('gimerra-working-copy');req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{const db=req.result,tx=db.transaction('records'),get=tx.objectStore('records').getAll();tx.oncomplete=()=>{db.close();resolve(Object.fromEntries(get.result.map(r=>[r.id,r])))}};
 }));
 const putRecords=(page,records)=>page.evaluate(records=>new Promise((resolve,reject)=>{
   const req=indexedDB.open('gimerra-working-copy');req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{const db=req.result,tx=db.transaction('records','readwrite'),store=tx.objectStore('records');for(const record of records)store.put(record);tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>{db.close();reject(tx.error)}};
 }),records);
 const clean=await readRecords(p);
 assert(clean.active&&clean.previous&&clean['ai-sync-pending'],'Meaningful active, previous and AI export fixtures exist');
 const other=await context.newPage();await other.goto(url);await button(other,'Open existing file').waitFor();
 const corrupt='{ "schemaVersion": 1, "broken": [';
 await putRecords(p,[{...clean.active,rawText:corrupt}]);
 await p.reload();await p.getByText('Preserved recovery document').waitFor();
 const preserved=(await readRecords(p)).recovery;assert.equal(preserved.doc.rawText,corrupt);
 const replacement={...clean.active,version:clean.active.version+1};
 if(newer)await putRecords(other,[replacement,clean.previous,clean['ai-sync-pending']]);
 await button(p,'Discard preserved draft').click();await button(p,'Confirm discard').click();
 await p.getByText('Preserved recovery document').waitFor({state:'hidden'});
 const after=await readRecords(other);
 assert(!after.recovery,'Only the displayed recovery is retired');
 assert.equal(after['retired-recovery']?.doc?.rawText,corrupt,'Exact retired raw document archived');
 assert.deepEqual(after.previous,clean.previous,'Prior safe recovery retained');
 if(newer){
   assert.deepEqual(after.active,replacement,'Stale preserved discard must not clear newer active');
   assert.deepEqual(after['ai-sync-pending'],clean['ai-sync-pending'],'Newer valid pending AI ticket retained');
   await p.getByText('Working copy changed in another tab').waitFor();
   assert.equal(await button(p,'Add Game').count(),0);
 }else{
   assert.equal(after.active,undefined,'Only exactly matching corrupt active is retired');
   assert.equal(after['ai-sync-pending'],undefined,'Retiring its own corrupt active clears only its AI ticket');
   await openFile(p);
 }
 assert.deepEqual(await diskData(p),original,'Recovery discard/reopen performs no file writes');
 assert.equal(await p.evaluate(()=>window.__fileTest.writes),0);
 await context.close();checks++;console.log(`File-only group ${checks} passed`);
 }
 // Acknowledging an invalid original is never permission to replace its backup.
 {
 const {context,page:p}=await makePage();
 const doc={rawText:'{broken original 東京',fileName:'original.json',reason:'corrupted_json',message:'Invalid original',capturedAt:'2026-12-31'};
 await p.evaluate(doc=>new Promise(resolve=>{const req=indexedDB.open('gimerra-working-copy');req.onsuccess=()=>{const db=req.result,tx=db.transaction('records','readwrite');tx.objectStore('records').put({id:'recovery',doc});tx.oncomplete=()=>{db.close();resolve()}};}),doc);
 await p.reload();await p.locator('[data-gimerra-preserved-safety]').waitFor();await button(p,'Keep copy & go back').click();await button(p,'Try demo').click();await button(p,'Exit demo').waitFor();await button(p,'Exit demo').click();
 const legacy=await diskData(p);delete legacy.datasetId;delete legacy.revision;legacy.games[0].playPriority='S — Must Play';
 const raw=JSON.stringify(legacy);await p.evaluate(raw=>localStorage.setItem('__gimerra_test_file__',raw),raw);await button(p,'Open existing file').click();await p.getByText(/Migration stopped because backing up/).waitFor();
 const stored=await p.evaluate(()=>new Promise(resolve=>{const req=indexedDB.open('gimerra-working-copy');req.onsuccess=()=>{const db=req.result,tx=db.transaction('records'),get=tx.objectStore('records').get('recovery');tx.oncomplete=()=>{db.close();resolve(get.result)}}}));
 assert.equal(stored.doc.rawText,doc.rawText);assert.equal(await p.evaluate(()=>localStorage.getItem('__gimerra_test_file__')),raw);assert.equal(await button(p,'Add Game').count(),0);assert.equal(await active(p),undefined);
 const pending=p.waitForEvent('download');await button(p,'Download raw JSON').click();assert.equal(await readFile(await(await pending).path(),'utf8'),doc.rawText);
 await context.close();checks++;console.log(`File-only preserved-original migration ${checks} passed`);
 }
 // Incomplete/unknown old checkpoint metadata must never hide actual recovery.
 for(const patch of [{hasDiskTarget:true}, {hasDiskTarget:'yes',hasUnsavedDiskChanges:false}, {hasDiskTarget:true,hasUnsavedDiskChanges:false,lastDiskContentHash:null}]){
 const {context,page:p}=await makePage();await openFile(p);const before=await active(p);
 await p.evaluate(patch=>new Promise(resolve=>{const req=indexedDB.open('gimerra-working-copy');req.onsuccess=()=>{const db=req.result,tx=db.transaction('records','readwrite'),store=tx.objectStore('records'),get=store.get('active');get.onsuccess=()=>{const record=get.result;record.meta={fileName:record.meta.fileName,...patch};store.put(record)};tx.oncomplete=()=>{db.close();resolve()}};}),patch);
 const unknown=await active(p);await p.reload();await p.locator('[data-gimerra-data-safety]').waitFor();assert.equal((await active(p)).rawText,before.rawText);assert.deepEqual(await active(p),unknown,'Metadata recognition performs no rewriting');
 await context.close();checks++;console.log(`File-only unknown checkpoint ${checks} passed`);
 }
 assert.deepEqual(errors,[]);console.log(`File-only browser checks passed (${checks} scenario groups).`);
} finally {await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
