// Comprime lo pintado fuera del hilo del juego. Los muros llegan por franjas; las baldosas, por tandas.
const jobs = new Map(), gz = () => { const c = new CompressionStream('gzip'), w = c.writable.getWriter(); return { w, out: new Response(c.readable).arrayBuffer() }; };
const one = async b => { const g = gz(); g.w.write(b); g.w.close(); return new Uint8Array(await g.out); };
const blank = b => { const v = new Uint32Array(b.buffer, b.byteOffset, b.byteLength >> 2); for (let i = 0; i < v.length; i++) if (v[i] >>> 24) return false; return true; };
onmessage = async ({ data: { n, k, l, i, b, end } }) => {
  try {
    // una lista de lienzos sueltos
    if (k === 'list') { const r = await Promise.all(l.map(one)); return postMessage({ n, r }, r.map(q => q.buffer)); }
    // baldosas de color y acabado: las que están vacías no se guardan
    if (k === 'tiles') { const r = await Promise.all(l.map(d => blank(d[0]) ? null : Promise.all(d.map(one)))); return postMessage({ n, r }, r.flat().filter(Boolean).map(q => q.buffer)); }
    // una franja más de la capa i
    const j = jobs.get(n) || jobs.set(n, []).get(n); if (b) { await (j[i] ||= gz()).w.write(b); return postMessage({ n, r: true }); }
    if (end) { j.forEach(g => g.w.close()); const r = (await Promise.all(j.map(g => g.out))).map(q => new Uint8Array(q)); jobs.delete(n); return postMessage({ n, r }, r.map(q => q.buffer)); }
  } catch (e) { jobs.delete(n); postMessage({ n, err: String(e?.message || e) }); }
};
