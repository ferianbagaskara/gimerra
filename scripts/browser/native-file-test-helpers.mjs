// A picker is scripted, but every byte read and written uses Chromium's real
// Origin Private File System (OPFS) FileSystemFileHandle and writable stream.
// This is not an OS picker, external volume, or cloud-sync simulation by itself.
export const PORTABLE_FILE = 'portable-gimerra.json';
export async function installNativeFilePicker(context, file = PORTABLE_FILE) {
  await context.addInitScript(file => {
    if (sessionStorage.getItem("__test_no_file_picker__")) {
      window.showOpenFilePicker = undefined;
      window.showSaveFilePicker = undefined;
      return;
    }
    const directory = () => navigator.storage.getDirectory();
    // Await the native handle before returning the picker result.
    window.showOpenFilePicker = async () => [await (await directory()).getFileHandle(file)];
    window.showSaveFilePicker = async () => (await directory()).getFileHandle('recovery-gimerra.json', { create: true });
  }, file);
}
export async function putNativeFile(page, raw, file = PORTABLE_FILE) {
  await page.evaluate(async ({ raw, file }) => {
    const directory = await navigator.storage.getDirectory();
    const handle = await directory.getFileHandle(file, { create: true });
    const writer = await handle.createWritable();
    await writer.write(raw);
    await writer.close();
  }, { raw, file });
}
export async function readNativeFile(page, file = PORTABLE_FILE) {
  return page.evaluate(async file => {
    const handle = await (await navigator.storage.getDirectory()).getFileHandle(file);
    if (!(handle instanceof FileSystemFileHandle)) throw new Error('Native OPFS handle required');
    return (await handle.getFile()).text();
  }, file);
}
export const readJournal = page => page.evaluate(() => new Promise((resolve, reject) => {
  const req = indexedDB.open('gimerra-working-copy');
  req.onerror = () => reject(req.error);
  req.onsuccess = () => {
    const db = req.result, tx = db.transaction('records'), values = tx.objectStore('records').getAll();
    tx.oncomplete = () => { db.close(); resolve(Object.fromEntries(values.result.map(record => [record.id, record]))); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  };
}));

export async function reopenNativeRecovery(page) {
  await page.getByRole('button',{name:'Open existing file',exact:true}).waitFor();
  if (await page.getByRole('button',{name:/Saved to file/}).count()) throw new Error('Recovery must not auto-enter editing');
  await page.evaluate(() => { window.showOpenFilePicker = async () => [await (await navigator.storage.getDirectory()).getFileHandle('recovery-gimerra.json')]; });
  await page.getByRole('button',{name:'Open existing file',exact:true}).click();
  await page.getByRole('button',{name:/Saved to file/}).waitFor();
}
