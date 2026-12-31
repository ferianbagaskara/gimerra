import fs from 'node:fs';
export const example = JSON.parse(fs.readFileSync('example-gimerra-data.json', 'utf8'));
export async function installFileHarness(target, initial = example) {
  await target.addInitScript(({ initial }) => {
    const key = '__gimerra_test_file__';
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(initial));
    const state = window.__fileTest = { permission: 'granted', failRead: false, failWrite: false, failClose: false, corruptClose: false, writes: 0, openCancelled: false, saveCancelled: false, newContent: '', holdClose: false, releaseClose: null, holdWrite: false, releaseWrite: null };
    const makeHandle = (key, name) => ({
      kind: 'file', name,
      queryPermission: async () => state.permission,
      requestPermission: async () => state.permission,
      getFile: async () => {
        if (state.failRead) { state.failRead = false; throw new Error('Synthetic file read failure'); }
        const content = localStorage.getItem(key) ?? '';
        return new File([content], name, { type: 'application/json', lastModified: 1234 });
      },
      createWritable: async () => {
        if (state.permission !== 'granted') throw new DOMException('Synthetic denied permission', 'NotAllowedError');
        let staged = '';
        return {
          write: async (value) => { if (state.failWrite) throw new Error('Synthetic write failure'); staged = typeof value === 'string' ? value : await value.text(); if(state.holdWrite){state.holdWrite=false;await new Promise(resolve=>state.releaseWrite=resolve);} },
          close: async () => { if (state.holdClose) { state.holdClose = false; await new Promise(resolve => { state.releaseClose = resolve; }); } if (state.failClose) throw new Error('Synthetic close failure'); state.writes++; localStorage.setItem(key, state.corruptClose ? '{"mismatch":true}' : staged); },
          abort: async () => { staged = ''; },
        };
      },
    });
    const handle = makeHandle(key, 'example-gimerra-data.json');
    const newHandle = makeHandle('__gimerra_test_new_file__', 'new-gimerra-data.json');
    window.__fileTestHandle = handle;
    window.__fileTestNewHandle = newHandle;
    window.showOpenFilePicker = async () => { if(state.openCancelled) throw new DOMException('Cancelled','AbortError'); return [handle]; };
    window.showSaveFilePicker = async () => { if(state.saveCancelled) throw new DOMException('Cancelled','AbortError'); localStorage.setItem('__gimerra_test_new_file__', state.newContent); return newHandle; };
  }, { initial });
}
export const waitSaved = p => p.getByRole('button', {name:/Saved to file|Tersimpan ke file/}).waitFor();
export async function setFileData(p, data) { await p.evaluate(data => localStorage.setItem('__gimerra_test_file__', typeof data === 'string' ? data : JSON.stringify(data)), data); }
export const diskData = p => p.evaluate(() => JSON.parse(localStorage.getItem('__gimerra_test_file__')));
export async function openFile(p, data, lang='en') {
  if (data !== undefined) await setFileData(p,data);
  try { await p.getByRole('button',{name:lang==='en'?'Open existing file':'Buka file yang ada',exact:true}).click(); } catch (error) { console.error('File-open gate state:', await p.locator('body').innerText()); throw error; }
  await waitSaved(p);
}
export const reopenAfterReload = p => openFile(p);

export const savedTargetData = p => p.evaluate(() => localStorage.getItem('__gimerra_test_new_file__'));

// Rescue verifies a new native target, then returns to welcome, never the editor.
export async function reopenSavedRecovery(p) {
  await p.getByRole('button', {name:'Open existing file',exact:true}).waitFor();
  if (await p.getByRole('button', {name:'Add Game',exact:true}).count()) throw new Error('Recovery save entered editing without explicit Open');
  await p.evaluate(() => { window.showOpenFilePicker = async () => [window.__fileTestNewHandle]; });
  await openFile(p);
}
