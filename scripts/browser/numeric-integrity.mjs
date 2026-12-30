import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { example, waitSaved } from './file-test-helpers.mjs';
import { installNativeFilePicker, putNativeFile, readNativeFile, readJournal } from './native-file-test-helpers.mjs';

// Actual Chromium OPFS file writes and rereads. Script only the picker result.
const server = await preview({ base: '/gimerra/', preview: { host: '127.0.0.1', port: 0 } });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ ...(process.env.GIMERRA_CHROME_PATH ? { executablePath: process.env.GIMERRA_CHROME_PATH } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const contexts = [], errors = [];
const button = (scope, name) => scope.getByRole('button', {name, exact:true});
const title = 'Numeric integrity synthetic game';
const fixture = (revision = 0) => ({ ...structuredClone(example), revision, games: [{ ...example.games[0], name:title, boughtPrice:12.34567, playPriority:'', gameplayExperience:'', category:[] }] });
const field = (p, label) => p.locator('.gimerra-library-select:visible').getByRole('combobox',{name:`${label}: ${title}`,exact:true});
const priceButton = p => p.getByRole('button',{name:`Price: ${title} —`,exact:false});
const inlinePrice = p => p.getByRole('textbox',{name:`Price: ${title}`,exact:true});
const form = p => p.getByRole('dialog',{name:'Edit Game'});
const fullPrice = p => form(p).locator('#game-form-price');
const edit = p => button(p,`Edit ${title}`).click();
const raw = data => JSON.stringify(data,null,2)+'\n';
const revisionAlert = p => p.getByRole('alert').filter({hasText:'This file has reached its revision limit'});
async function make(source, width=1440, theme='light', open=true) {
  const context = await browser.newContext({ viewport:{width,height:900}, colorScheme:theme, acceptDownloads:true, reducedMotion:'reduce' }); contexts.push(context);
  await installNativeFilePicker(context);
  const p = await context.newPage();
  p.on('pageerror', e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  await p.goto(url); await button(p,'Open existing file').waitFor(); await putNativeFile(p,source);
  await button(p,'Open existing file').click();
  if(open){await waitSaved(p); await button(p.locator('nav:visible'),'Library').click();}
  return {context,p};
}
async function saveForm(p){ await button(form(p),'Save Changes').click(); await form(p).waitFor({state:'hidden'}); await waitSaved(p); }
async function bytesUnchanged(p, before, revision){
  assert.equal(await readNativeFile(p),before);
  assert.equal((await readJournal(p)).active.data.revision,revision);
}
try {
  // An unchanged form must not consume a revision or supersede the active AI
  // ticket, including when the next revision is the final safe integer.
  for(const revision of [3,Number.MAX_SAFE_INTEGER-1]) {
    const source=fixture(revision);
    source.games[0].name=` ${title} `; // raw spelling is retained on a no-op
    source.games[0].gameStore=' Steam ';
    source.games[0].gameplayExperience=' Epic Adventure ';
    source.games[0].category=[' Narrative ','RPG'];
    const before=raw(source).replace('12.34567','1.23456700e1');
    const {p,context}=await make(before);
    await button(p.locator('nav:visible'),'Overview').click();await button(p,'Sync JSON').click();
    const ai=p.getByRole('dialog',{name:'AI Sync (Prompt & Merge)'});await ai.getByText(/Pending export saved in this browser/).waitFor();
    const pending=p.waitForEvent('download');await button(ai,'Download JSON').click();const exported=await readFile(await(await pending).path(),'utf8');
    await button(ai,'Cancel').click();await ai.waitFor({state:'hidden'});
    await button(p.locator('nav:visible'),'Library').click();
    const journalBefore=await readJournal(p);assert(journalBefore['ai-sync-pending']);
    await edit(p);await saveForm(p);
    await bytesUnchanged(p,before,revision);assert.deepEqual(await readJournal(p),journalBefore,'Unchanged form must not write journal or invalidate AI ticket');
    assert.equal(await revisionAlert(p).count(),0);assert(!(await button(p,`Edit ${title}`).isDisabled()));
    // Changing and restoring a field is also a semantic no-op.
    await edit(p);await form(p).locator('#game-form-status').selectOption('On Hold');await form(p).locator('#game-form-status').selectOption(source.games[0].backlogStatus);await saveForm(p);
    await bytesUnchanged(p,before,revision);assert.deepEqual(await readJournal(p),journalBefore);
    // A normal explicit full-form status edit still advances once, leaves the
    // high-precision price and exact imported tags/store untouched, and
    // invalidates the stale AI export only after actual data changes.
    await button(p.locator('nav:visible'),'Overview').click();await button(p,'Sync JSON').click();await ai.getByText(/Pending export saved in this browser/).waitFor();
    const resumed=p.waitForEvent('download');await button(ai,'Download JSON').click();assert.equal(await readFile(await(await resumed).path(),'utf8'),exported);
    await button(ai,'Cancel').click();await ai.waitFor({state:'hidden'});await button(p.locator('nav:visible'),'Library').click();
    await edit(p);await form(p).locator('#game-form-status').selectOption('Completed');await saveForm(p);
    const saved=JSON.parse(await readNativeFile(p));assert.equal(saved.revision,revision+1);assert.equal(saved.games[0].backlogStatus,'Completed');
    for(const key of ['name','myRating','boughtPrice','gameStore','playPriority','gameplayExperience','category','addedAt','id'])assert.deepEqual(saved.games[0][key],journalBefore.active.data.games[0][key],`Unchanged field ${key}`);
    assert.equal((await readJournal(p))['ai-sync-pending'],undefined);
    if(revision===Number.MAX_SAFE_INTEGER-1){await revisionAlert(p).waitFor();assert(await button(p,`Edit ${title}`).isDisabled());}
    await context.close();console.log(`PASS unchanged full form leaves exact raw bytes, recovery records, and AI ticket at ${revision}; one explicit edit advances once with untouched fields preserved`);
  }
  {
    const before=raw(fixture()); const {p,context}=await make(before);
    await edit(p);
    assert.equal(await fullPrice(p).inputValue(),'12,35');
    for(const invalid of ['-50','abc','1e4','12,345',',','70368744177664,01','90071992547409,91']){
      await fullPrice(p).fill(invalid); await button(form(p),'Save Changes').click();
      await form(p).getByRole('alert').filter({hasText:/valid non-negative price/}).waitFor();
      const shown = await fullPrice(p).inputValue();
      assert.equal(invalid.length>13 ? shown.replaceAll('.', '') : shown, invalid, 'Invalid text remains correctable (grouping only may change spelling)');
      assert.equal(await fullPrice(p).getAttribute('aria-invalid'),'true');
      await bytesUnchanged(p,before,0);
    }
    // Verify that a valid pasted currency amount remains the exact requested decimal.
    await fullPrice(p).selectText();
    await fullPrice(p).evaluate(el=>{ const data=new DataTransfer(); data.setData('text/plain','Rp 1.234,50'); el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true})); });
    assert.equal(await fullPrice(p).inputValue(),'1.234,50');
    await saveForm(p);
    const first=JSON.parse(await readNativeFile(p));
    assert.equal(first.games[0].boughtPrice,1234.5); assert.equal(first.revision,1);
    assert.deepEqual(first.games[0].category,fixture().games[0].category);
    await edit(p); await fullPrice(p).fill(''); await saveForm(p);
    const blank=JSON.parse(await readNativeFile(p)); assert.equal(blank.games[0].boughtPrice,0); assert.equal(blank.revision,2);
    await context.close(); console.log('PASS full editor rejects invalid nonempty text without writes, correctable error, exact valid formatted paste, deliberate zero');
  }
  {
    const before=raw(fixture()); const {p,context}=await make(before,390,'dark');
    await edit(p); await form(p).locator('#game-form-name').fill(title+' renamed'); await saveForm(p);
    const saved=JSON.parse(await readNativeFile(p)); assert.equal(saved.games[0].boughtPrice,12.34567); assert.equal(saved.revision,1);
    await context.close();
    const second=await make(before,390,'dark');
    await priceButton(second.p).click();
    await inlinePrice(second.p).fill('70368744177664,01'); await inlinePrice(second.p).press('Enter');
    await second.p.getByRole('alert').filter({hasText:/non-negative/}).waitFor(); await bytesUnchanged(second.p,before,0);
    await inlinePrice(second.p).press('Escape');
    await priceButton(second.p).click(); await inlinePrice(second.p).fill('70368744177664,02'); await inlinePrice(second.p).press('Enter'); await waitSaved(second.p);
    const accepted=JSON.parse(await readNativeFile(second.p)); assert.equal(accepted.games[0].boughtPrice,70368744177664.02); assert.equal(accepted.revision,1);
    await second.context.close(); console.log('PASS unchanged high-precision amount survives full editor and unsafe cent is blocked without losing correct exact cent input');
  }
  for(const lexeme of ['9007199254740993','1.0000000000000001','1e-999','1e309']) {
    const before=raw(fixture()).replace('12.34567',lexeme); const {p,context}=await make(before,1440,'light',false);
    await p.getByRole('alert').filter({hasText:/cannot be represented without changing its decimal value/}).waitFor();
    assert.equal(await readNativeFile(p),before); assert.equal(await p.getByRole('button',{name:/Saved to file/}).count(),0); assert.equal(await button(p,`Edit ${title}`).count(),0);
    await context.close();
  }
  {
    const before=raw(fixture()).replace('12.34567','1.23456700e1'); const {p,context}=await make(before);
    assert.equal(await readNativeFile(p),before); await field(p,'Status').selectOption('Completed'); await waitSaved(p);
    const saved=JSON.parse(await readNativeFile(p)); assert.equal(saved.games[0].boughtPrice,12.34567); assert.equal(saved.revision,1);
    await context.close(); console.log('PASS raw lossy import tokens rejected before activating edits; harmless exponent/trailing zero representation preserved mathematically');
  }
  {
    const before=raw(fixture(Number.MAX_SAFE_INTEGER-1)); const {p,context}=await make(before);
    await field(p,'Status').selectOption('Completed'); await waitSaved(p); await revisionAlert(p).waitFor();
    const terminal=await readNativeFile(p), saved=JSON.parse(terminal);
    assert.equal(saved.revision,Number.MAX_SAFE_INTEGER); assert.equal(saved.games[0].backlogStatus,'Completed');
    assert(await field(p,'Status').isDisabled()); assert(await field(p,'Rating').isDisabled()); assert(await field(p,'Store').isDisabled());
    assert(await priceButton(p).isDisabled()); assert(await button(p,`Edit ${title}`).isDisabled());
    await p.locator('header button[aria-label="Settings"]').click();
    assert(await p.locator('#gimerra-currency-select').isDisabled()); assert(await button(p,'Manage Vocabularies').isDisabled()); await p.keyboard.press('Escape');
    await p.getByRole('button',{name:/Saved to file/}).click();assert(await p.getByRole('button',{name:'AI Sync (Prompt & Merge)',exact:true}).isDisabled());await p.keyboard.press('Escape');assert(await button(p,'Add Game').isDisabled());
    const download = p.waitForEvent('download'); await button(revisionAlert(p),'Download backup JSON').click(); assert.equal(await readFile(await (await download).path(),'utf8'),terminal);
    await bytesUnchanged(p,terminal,Number.MAX_SAFE_INTEGER);
    await p.reload(); await button(p,'Open existing file').click(); await waitSaved(p); await revisionAlert(p).waitFor();
    await bytesUnchanged(p,terminal,Number.MAX_SAFE_INTEGER);
    await context.close(); console.log('PASS last safe revision verified to disk, terminal read-only state and exact backup, reload does not advance or rewrite');
  }
  {
    const source=fixture(Number.MAX_SAFE_INTEGER-1);const {p,context}=await make(raw(source));
    await button(p.locator('nav:visible'),'Overview').click();await button(p,'Sync JSON').click();
    const ai=p.getByRole('dialog',{name:'AI Sync (Prompt & Merge)'});await ai.getByText(/Pending export saved in this browser/).waitFor();
    const pending=p.waitForEvent('download');await button(ai,'Download JSON').click();const proposal=JSON.parse(await readFile(await(await pending).path(),'utf8'));
    proposal.games[0].playPriority='P1 — Must Play';await ai.getByRole('tab',{name:/Import & Review/}).click();await ai.locator('#ai-sync-json-input').fill(JSON.stringify(proposal));await button(ai,'Analyze JSON').click();await button(ai,'Apply 1 Approved Fills').click();
    await ai.waitFor({state:'hidden'});await waitSaved(p);await revisionAlert(p).waitFor();const terminal=await readNativeFile(p), saved=JSON.parse(terminal);
    assert.equal(saved.games[0].playPriority,'P1 — Must Play');assert.equal(saved.revision,Number.MAX_SAFE_INTEGER);assert.equal((await readJournal(p))['ai-sync-pending'],undefined);
    await p.getByRole('button',{name:/Saved to file/}).click();assert(await p.getByRole('button',{name:'AI Sync (Prompt & Merge)',exact:true}).isDisabled());await p.keyboard.press('Escape');await bytesUnchanged(p,terminal,Number.MAX_SAFE_INTEGER);
    await context.close();console.log('PASS AI apply advances the last safe revision once, consumes ticket, then cannot start another mutation');
  }
  {
    const source=structuredClone(example), before=raw(source);const {p,context}=await make(before);
    await button(p.locator('nav:visible'),'Overview').click();const first=source.games[0];const quick=p.getByRole('combobox',{name:`Backlog Status: ${first.name}`,exact:true});
    await quick.selectOption('N/A — Software');await form(p).waitFor();await bytesUnchanged(p,before,source.revision);
    await button(form(p),'Cancel').last().click();await form(p).waitFor({state:'hidden'});assert.equal(await quick.inputValue(),first.backlogStatus);await bytesUnchanged(p,before,source.revision);
    await quick.selectOption('N/A — Software');await form(p).waitFor();await form(p).locator('#game-form-status').selectOption('N/A — Software');await button(form(p),'Cancel').last().click();await form(p).waitFor({state:'hidden'});await bytesUnchanged(p,before,source.revision);
    await quick.selectOption('Completed');await waitSaved(p);const saved=JSON.parse(await readNativeFile(p));assert.equal(saved.revision,source.revision+1);assert.equal(saved.games[0].backlogStatus,'Completed');for(const key of ['myRating','playPriority','gameplayExperience','category','boughtPrice','gameStore'])assert.deepEqual(saved.games[0][key],first[key]);
    await context.close();console.log('PASS Overview Software quick status requires full form review; cancel/no-op retains exact bytes, ordinary status still saves only its intended field');
  }
  assert.deepEqual(errors,[]);
  console.log('Data integrity: 12 scenario groups passed (native OPFS; exact source bytes and recovery revisions).');
} finally {
  await Promise.all(contexts.map(c=>c.close())); await browser.close(); await new Promise(resolve=>server.httpServer.close(resolve));
}
