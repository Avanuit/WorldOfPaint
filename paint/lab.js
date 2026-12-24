// Mesa de pruebas: pinta muestras pequeñas con el mismo motor del muro, para que lo que ves en los menús sea exacto.
import * as THREE from 'three';
import { Sprayer, Surface } from './spray.js';
import { read } from './read.js';

export class Lab {
  constructor(renderer) { this.r = renderer; this.sp = new Sprayer(renderer, { budget: 0 }); this.sf = new Map(); }
  surface(W, H) { const k = W + 'x' + H; let s = this.sf.get(k); if (!s) { s = new Surface({ id: k, name: k, origin: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], w: W / 1000, h: H / 1000, ppm: 1000 }, 8192); s.alloc(this.r); s.rt.textures.forEach(t => { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }); this.sf.set(k, s); } return s; }
  // path(t) → [x, y, distancia?] con t de 0 a 1; mpp: metros por píxel del lienzo
  draw(canvas, { cap, paint, p, path, ms = 420, mpp = .001, hold = 0 }) {
    const W = canvas.width, H = canvas.height, s = this.surface(W, H), sp = this.sp, r = this.r; s.ppm = 1 / mpp; sp.surf = s; sp.cap = { ...cap, spat: Math.min(.5, cap.spat) * .5 }; sp.paint = { ...paint }; Object.assign(sp.p, p, { drips: 0, erase: false }); sp.drips = []; sp.count = 0; sp.rec = null; sp.on = false; sp.flick = null;
    const c = r.getRenderTarget(), ca = r.getClearAlpha(); r.setRenderTarget(s.rt); r.setClearColor(0, 0); r.clear(); r.setRenderTarget(c);
    const n = Math.max(2, Math.round(ms / 8)), dt = ms / 1000 / n, at = t => { const q = path(t); if (q[2]) sp.p.dist = q[2]; return { x: q[0], y: H - q[1] }; }, a = at(0); sp.begin(s, a.x, a.y); if (path(0)[2]) sp.dE = path(0)[2];
    for (let i = 1; i <= n; i++) { sp.move([at(i / n)], dt); sp.use(sp.paint); sp.flush(); } for (let i = 0; i < hold / 8; i++) sp.move([], .008);
    sp.end(); for (let i = 0; i < 90 && sp.flick; i++) { sp.runFlick(.008); } sp.use(sp.paint); sp.flush(); sp.rec = null; sp.closing = false; sp.surf = null; s.dirty = false;
    r.setRenderTarget(c); r.setClearAlpha(ca); const N = canvas._n = (canvas._n || 0) + 1; read(r, s.rt, [[0, 0, W, H]]).then(q => this.print(canvas, q[0][0], W, H, N), e => console.warn(e));
  }
  print(canvas, b, W, H, N) {
    if (N < (canvas._s || 0) || canvas.width !== W || canvas.height !== H) return; canvas._s = N; const x = canvas.getContext('2d'), im = x.createImageData(W, H), d = im.data; for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) { const f = ((H - 1 - y) * W + i) * 4, t = (y * W + i) * 4, al = b[f + 3]; if (!al) continue; const k = 255 / al; d[t] = b[f] * k; d[t + 1] = b[f + 1] * k; d[t + 2] = b[f + 2] * k; d[t + 3] = al; } x.putImageData(im, 0, 0);
  }
}
