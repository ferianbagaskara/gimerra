// Serve the identical production directory at root and a project prefix, without
// Vite's SPA fallback masking missing assets. No alternate build or remote service.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright-core';
import { installNativeFilePicker, putNativeFile, readNativeFile, readJournal } from './native-file-test-helpers.mjs';
import { example, waitSaved } from './file-test-helpers.mjs';
const root=resolve('dist');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.woff':'font/woff','.svg':'image/svg+xml','.json':'application/json'};
const server=createServer(async(req,res)=>{
 try{
  let path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(path.startsWith('/gimerra/'))path=path.slice('/gimerra'.length);
  const file=resolve(root,'.'+(path==='/'?'/index.html':path));
  if(!file.startsWith(root+'/'))throw new Error('invalid path');
  res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream');res.end(await readFile(file));
 }catch{res.statusCode=404;res.end('Not found');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({...(process.env.GIMERRA_CHROME_PATH?{executablePath:process.env.GIMERRA_CHROME_PATH}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];const button=(p,name)=>p.getByRole('button',{name,exact:true});
try{
 const files=await readdir(root,{recursive:true});
 assert(!files.some(f=>/manifest\.webmanifest|(^|\/)sw\.js$|workbox-/i.test(f)),'No PWA output');
 const html=(await readFile(resolve(root,'index.html'),'utf8')).replaceAll('&#39;', "'");
 assert(!html.includes('rel="manifest"'));
 assert.match(html,/connect-src 'none'/);assert.match(html,/base-uri 'none'/);
 for(const prefix of ['/','/gimerra/']) for(const theme of ['light','dark']) for(const width of [320,1440]){
  const c=await browser.newContext({viewport:{width,height:900},colorScheme:theme,acceptDownloads:true});
  await installNativeFilePicker(c);
  await c.addInitScript(()=>{window.__portableCsp=[];addEventListener('securitypolicyviolation',e=>window.__portableCsp.push(e.violatedDirective));});
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});p.on('request',r=>{if(!r.url().startsWith(origin+'/'))errors.push(`Outbound ${r.url()}`);else {const path=new URL(r.url()).pathname; if(prefix==='/gimerra/'&&!path.startsWith(prefix))errors.push(`Escaped project prefix ${path}`);if(prefix==='/'&&path.startsWith('/gimerra/'))errors.push(`Hardcoded project prefix ${path}`);}});
  const url=origin+prefix;await p.goto(url);await button(p,'Open existing file').waitFor();await p.evaluate(()=>document.fonts.ready);
  assert.deepEqual(await p.locator('.erra-welcome-actions button').allTextContents(),['Open existing file','Create new file','Try demo']);
  assert.equal(await p.locator('.erra-welcome-card button').count(),3);
  assert.equal(await p.locator('[data-gimerra-data-safety]').count(),0);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(await p.evaluate(()=>window.__portableCsp),[]);
  assert.equal(await p.evaluate(async()=>('serviceWorker'in navigator)?(await navigator.serviceWorker.getRegistrations()).length:0),0);
  await p.screenshot({path:`/tmp/gimerra-portable-${prefix==='/'?'root':'prefix'}-${theme}-${width}.png`});
  const original=JSON.stringify(example,null,2)+'\n';await putNativeFile(p,original);await button(p,'Open existing file').click();await waitSaved(p);
  const clean=await readJournal(p);await p.reload();await button(p,'Open existing file').waitFor();
  assert.equal(await p.locator('.erra-welcome-card button').count(),3,'Saved journal does not add a fourth action');
  assert.deepEqual(await readJournal(p),clean,'Clean reload preserves complete journal');assert.equal(await readNativeFile(p),original);
  await button(p,'Try demo').click();await button(p,'Exit demo').waitFor();await button(p,'Exit demo').click();
  assert.deepEqual(await readJournal(p),clean,'Demo does not rewrite clean recovery');
  await button(p,'Open existing file').click();await waitSaved(p);
  await p.locator('header button[aria-controls="gimerra-file-actions"]').click();await button(p,'Close / Switch file').click();await button(p,'Open existing file').waitFor();
  assert.equal(await p.locator('.erra-welcome-card button').count(),3);assert.equal(p.url(),url);
  assert.deepEqual(await readJournal(p),clean,'Close/Switch is UI only');
  await c.close();console.log(`PASS identical production ${prefix} ${theme} ${width}: assets, three actions, native bytes, reload, demo and close`);
 }
 assert.deepEqual(errors,[]);console.log('Portable welcome: 8 production scenarios passed. Native OPFS bytes, scripted picker, not OS/cloud sync.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
