// Tus obras se guardan solas en este navegador (IndexedDB), comprimidas y sin pérdida.
let base = null; const open = () => base ||= new Promise((ok, no) => { const q = indexedDB.open(/[?&]debug/.test(location.search) ? 'worldofpaint-test' : 'worldofpaint', 1); q.onupgradeneeded = () => q.result.createObjectStore('walls'); q.onsuccess = () => { const db = q.result; db.onversionchange = () => { db.close(); base = null; }; db.onclose = () => { base = null; }; ok(db); }; q.onerror = () => { base = null; no(q.error); }; });
const run = async (mode, f) => { const db = await open(); return new Promise((ok, no) => { const t = db.transaction('walls', mode), q = f(t.objectStore('walls')); t.oncomplete = () => { ok(q.result); }; t.onerror = () => no(t.error); }); };
const pipe = async (b, s) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer());
export async function save(key, d) { if (!d) return run('readwrite', s => s.delete(key)); const data = await Promise.all(d.data.map(b => pipe(b, new CompressionStream('gzip')))); return run('readwrite', s => s.put({ ...d, data }, key)); }
export const has = async key => await run('readonly', s => s.count(key)) > 0;
export async function load(key) { const d = await run('readonly', s => s.get(key)); if (!d) return null; d.data = await Promise.all(d.data.map(b => pipe(b, new DecompressionStream('gzip')))); return d; }
// baldosas del resto del escenario: una entrada por baldosa
export async function loadAll(prefix) { const l = await run('readonly', s => s.getAll(IDBKeyRange.bound(prefix, prefix + '\uffff'))); for (const d of l) d.data = await Promise.all(d.data.map(b => pipe(b, new DecompressionStream('gzip')))); return l; }
// todo lo de una escena de una vez: sacarlo, borrarlo y devolverlo
const span = p => IDBKeyRange.bound(p, p + '\uffff');
export const grab = async p => { const [k, v] = await Promise.all([keys(p), run('readonly', s => s.getAll(span(p)))]); return k.map((q, i) => [q, v[i]]); };
export const wipe = p => run('readwrite', s => s.delete(span(p)));
export const give = l => run('readwrite', s => { for (const [k, v] of l) s.put(v, k); return {}; });
export const keys = prefix => run('readonly', s => s.getAllKeys(IDBKeyRange.bound(prefix, prefix + '\uffff')));
export async function loadSome(list) { const db = await open(), l = await new Promise((ok, no) => { const t = db.transaction('walls'), s = t.objectStore('walls'), o = list.map(k => s.get(k)); t.oncomplete = () => ok(o.map(q => q.result)); t.onerror = () => no(t.error); }); return Promise.all(l.map(async d => d && { ...d, data: await Promise.all(d.data.map(b => pipe(b, new DecompressionStream('gzip')))) })); }
// diseños propios: el archivo tal cual
export const put = (key, v) => run('readwrite', s => v ? s.put(v, key) : s.delete(key));
export const designs = () => run('readonly', s => s.getAll(IDBKeyRange.bound('design:', 'design:\uffff')));
// plantillas de stencil: el recorte ya hecho, listo para pegar
export const stencils = () => run('readonly', s => s.getAll(IDBKeyRange.bound('stencil:', 'stencil:\uffff')));
// las fotos del celular
export const foto = (t, v) => put('foto:' + t, v);
export const fotos = () => run('readonly', s => s.getAll(IDBKeyRange.bound('foto:', 'foto:\uffff')));
