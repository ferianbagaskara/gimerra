import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { installFileHarness, openFile } from './file-test-helpers.mjs';
const server=await preview({preview:{host:'127.0.0.1',port:0}});const url=server.resolvedUrls.local[0];
const browser=await chromium.launch({...(process.env.GIMERRA_CHROME_PATH?{executablePath:process.env.GIMERRA_CHROME_PATH}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
const button=(p,name)=>p.getByRole('button',{name,exact:true});const errors=[];
try {
 for(const width of [320,390,1440])for(const theme of ['light','dark'])for(const font of [16,20]){
  const c=await browser.newContext({viewport:{width,height:width<500?640:900},colorScheme:theme,acceptDownloads:true});await installFileHarness(c);const p=await c.newPage();
  const cdp=await c.newCDPSession(p);await cdp.send('Page.setFontSizes',{fontSizes:{standard:font,fixed:font}});p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await openFile(p);
  const file=p.locator('header button[aria-controls="gimerra-file-actions"]');await file.click();const pending=p.waitForEvent('download');await button(p,'Download backup JSON').click();await pending;
  const toast=p.getByRole('status').filter({hasText:'Download requested.'});await toast.waitFor();
  async function check(el,long=false){const m=await el.evaluate(el=>{const r=el.getBoundingClientRect(),text=el.querySelector('span.min-w-0').getBoundingClientRect(),dismiss=el.querySelector('button').getBoundingClientRect();return {x:r.x,right:r.right,y:r.y,bottom:r.bottom,w:r.width,h:r.height,textW:text.width,textRight:text.right,dismissX:dismiss.x,dismissRight:dismiss.right,dismissH:dismiss.height,viewport:innerWidth,height:innerHeight};});assert(m.x>=15&&m.right<=m.viewport-15);assert(m.y>=0&&m.bottom<=m.height);assert(m.h<=160,'No tall one-word-per-line tower');assert(m.textRight<m.dismissX&&m.dismissRight<=m.right);assert(m.dismissH>=44);if(width<500&&long){assert(m.w>=width-2*font-1,'Long toast uses viewport width minus its rem gutters');assert(m.textW>=(width-2*font)/2,'Message retains at least half the available width after enlarged controls');}}
  await check(toast,true);await p.screenshot({path:`/tmp/gimerra-toast-${theme}-${width}-font${font}.png`});await button(toast,'Dismiss').click();await toast.waitFor({state:'hidden'});
  await file.click();await button(p,'Close / Switch file').click();await button(p,'Open existing file').waitFor();const closed=p.getByRole('status').filter({hasText:'File closed.'});await closed.waitFor();await check(closed);assert((await closed.boundingBox()).height<=80);await button(closed,'Dismiss').click();await closed.waitFor({state:'hidden'});assert(await button(p,'Open existing file').isEnabled());
  await c.close();console.log(`PASS toast ${width}px ${theme} font${font}: long/short messages, usable text width, no internal overlap, dismiss and unchanged welcome`);
 }
 assert.deepEqual(errors,[]);console.log('Toast layout: 12 production groups passed.');
}finally{await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
