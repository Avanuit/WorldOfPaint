// Tus obras se guardan solas en este navegador (IndexedDB), comprimidas y sin pérdida.
let base = null; const open = () => base ||= new Promise((ok, no) => { const q = indexedDB.open(/[?&]debug/.test(location.search) ? 'worldofpaint-test' : 'worldofpaint', 1); q.onupgradeneeded = () => q.result.createObjectStore('walls'); q.onsuccess = () => { const db = q.result; db.onversionchange = () => { db.close(); base = null; }; db.onclose = () => { base = null; }; ok(db); }; q.onerror = () => { base = null; no(q.error); }; });
const run = async (mode, f) => { const db = await open(); return new Promise((ok, no) => { const t = db.transaction('walls', mode), q = f(t.objectStore('walls')); t.oncomplete = () => { ok(q.result); }; t.onerror = () => no(t.error); }); };
const pipe = async (b, s) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer());
// la compresión va en otro hilo; si el navegador no lo permite, se hace aquí
let wk, wn = 0; const wait = new Map(), hand = () => { if (wk === undefined) try { wk = new Worker(new URL('./store-worker.js', import.meta.url)); wk.onmessage = ({ data: q }) => { const j = wait.get(q.n); wait.delete(q.n); q.err ? j?.no(new Error(q.err)) : j?.ok(q.r); }; wk.onerror = e => { e.preventDefault?.(); wk = null; for (const j of wait.values()) j.no(new Error('worker')); wait.clear(); }; } catch { wk = null; } return wk; };
const ask = (m, move) => new Promise((ok, no) => { if (!hand()) return no(new Error('worker')); wait.set(m.n, { ok, no }); wk.postMessage(m, move || []); });
const zip = l => ask({ n: ++wn, k: 'list', l }).catch(() => Promise.all(l.map(b => pipe(b, new CompressionStream('gzip')))));
export async function save(key, d) { if (!d) return run('readwrite', s => s.delete(key)); const data = await zip(d.data); return run('readwrite', s => s.put({ ...d, data }, key)); }
// un muro entero, franja a franja: part(capa, desde, filas) entrega los píxeles cuando los tenga
export async function saveWall(key, d, part, layers = 2) {
  const rows = Math.max(8, Math.floor(3e6 / (d.w * 4))), n = ++wn; let list = null; if (!hand()) list = [];
  for (let i = 0; i < layers; i++) { const l = []; for (let y = 0; y < d.h; y += rows) { const b = await part(i, y, Math.min(rows, d.h - y)); list ? l.push(b) : await ask({ n, i, b }, [b.buffer]); } if (list) list.push(await pipe(new Blob(l), new CompressionStream('gzip'))); }
  const data = list || await ask({ n, end: true }); return run('readwrite', s => s.put({ ...d, data }, key));
}
// una tanda de baldosas de una sola vez. Devuelve cuáles tenían pintura
export async function saveTiles(ks, D) {
  const l = D.map(d => d.data), r = await ask({ n: ++wn, k: 'tiles', l }).catch(() => Promise.all(l.map(async d => { let any = false; for (let i = 3; i < d[0].length && !any; i += 4) any = !!d[0][i]; return any ? Promise.all(d.map(b => pipe(b, new CompressionStream('gzip')))) : null; })));
  await run('readwrite', s => { ks.forEach((k, i) => r[i] ? s.put({ ...D[i], data: r[i] }, k) : s.delete(k)); return {}; }); return r.map(Boolean);
}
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
