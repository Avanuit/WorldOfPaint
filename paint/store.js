// Tus obras se guardan solas en este navegador (IndexedDB), comprimidas y sin pérdida.
const open = () => new Promise((ok, no) => { const q = indexedDB.open(/[?&]debug/.test(location.search) ? 'worldofpaint-test' : 'worldofpaint', 1); q.onupgradeneeded = () => q.result.createObjectStore('walls'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const run = async (mode, f) => { const db = await open(); return new Promise((ok, no) => { const t = db.transaction('walls', mode), q = f(t.objectStore('walls')); t.oncomplete = () => { ok(q.result); db.close(); }; t.onerror = () => no(t.error); }); };
const pipe = async (b, s) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer());
export async function save(key, d) { if (!d) return run('readwrite', s => s.delete(key)); const data = await Promise.all(d.data.map(b => pipe(b, new CompressionStream('gzip')))); return run('readwrite', s => s.put({ ...d, data }, key)); }
export async function load(key) { const d = await run('readonly', s => s.get(key)); if (!d) return null; d.data = await Promise.all(d.data.map(b => pipe(b, new DecompressionStream('gzip')))); return d; }
// baldosas del resto del escenario: una entrada por baldosa
export async function loadAll(prefix) { const l = await run('readonly', s => s.getAll(IDBKeyRange.bound(prefix, prefix + '\uffff'))); for (const d of l) d.data = await Promise.all(d.data.map(b => pipe(b, new DecompressionStream('gzip')))); return l; }
// diseños propios: el archivo tal cual
export const put = (key, v) => run('readwrite', s => v ? s.put(v, key) : s.delete(key));
export const designs = () => run('readonly', s => s.getAll(IDBKeyRange.bound('design:', 'design:\uffff')));
// plantillas de stencil: el recorte ya hecho, listo para pegar
export const stencils = () => run('readonly', s => s.getAll(IDBKeyRange.bound('stencil:', 'stencil:\uffff')));
