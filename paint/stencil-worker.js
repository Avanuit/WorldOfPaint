// El recorte corre en un hilo aparte para no frenar el juego.
import { look, build } from './stencil.js';
let I = null, key = null; onmessage = e => { const { n, id, img, opt, size } = e.data; try { if (img) { I = look(img); key = id; } if (key !== id) throw new Error('imagen'); const r = build(I, opt, size); postMessage({ n, r: { ...r, kind: I.kind } }, (r.layers || []).map(l => l.sdf.buffer)); } catch (x) { postMessage({ n, err: String(x?.message || x) }); } };
