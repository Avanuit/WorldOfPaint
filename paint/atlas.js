// Lienzo para todo lo que no es un muro principal: suelo, techo, columnas, muebles…
// El mundo se divide en cubos de 1 m; cada cubo tiene hasta seis caras y cada cara pintada recibe
// baldosas del atlas, una por capa de 12,5 cm de profundidad (así un banco no comparte pintura con la pared de atrás). Una tabla pequeña dice al material dónde está la baldosa de cada punto.
import * as THREE from 'three';

const TW = 2048, DZ = 8, OFF = [.37, .29, .41];   // desfase de la rejilla: evita que un muro caiga justo en un borde
export const PLANE = [[2, 1], [2, 1], [0, 2], [0, 2], [0, 1], [0, 1]];   // ejes del mundo que usa cada cara

// Plano provisional sobre el que se dibuja un trazo
export class Chart {
  constructor(p, n, u, ppm) { this.free = true; this.o = p.clone(); this.n = n.clone().normalize(); this.u = u.clone().addScaledVector(this.n, -u.dot(this.n)).normalize(); this.v = this.n.clone().cross(this.u).normalize(); this.ppm = ppm; this.name = 'Esta zona'; }
  toPx(p, out) { const d = p.clone().sub(this.o); out.x = d.dot(this.u) * this.ppm; out.y = d.dot(this.v) * this.ppm; return out; }
  toWorld(x, y, z = 0) { return this.o.clone().addScaledVector(this.u, x / this.ppm).addScaledVector(this.v, y / this.ppm).addScaledVector(this.n, z); }
}

export class Atlas {
  constructor(renderer, box, { tile = 512, max = 8192 } = {}) {
    this.r = renderer; this.key = '@'; this.tile = tile; this.gut = tile / 32; this.inner = tile - this.gut * 2; this.ppm = this.inner; this.max = max;
    this.min = box[0].map((v, i) => Math.floor(v + OFF[i])); this.dim = box[1].map((v, i) => Math.floor(v + OFF[i]) - this.min[i] + 1);
    const [x, y, z] = this.dim, n = x * y * z * DZ, h = Math.ceil(n * 6 / TW); this.span = n; this.data = new Uint8Array(TW * h * 4); this.table = new THREE.DataTexture(this.data, TW, h); this.table.needsUpdate = true;
    this.tiles = new Map(); this.free = []; this.dirty = new Set(); this.W = this.H = 0; this.rt = null; this.none = new THREE.DataTexture(new Uint8Array(4), 1, 1); this.none.needsUpdate = true;
    this.uniforms = { uAt: { value: this.none }, uAtM: { value: this.none }, uAtT: { value: this.table }, uAtMin: { value: new THREE.Vector3(...this.min) }, uAtDim: { value: new THREE.Vector3(...this.dim) }, uAtS: { value: new THREE.Vector2(1, 1) }, uAtOn: { value: 0 } };
    this.defs = { AT_TILE: tile.toFixed(1), AT_GUT: this.gut.toFixed(1), AT_IN: this.inner.toFixed(1), AT_OFF: `vec3(${OFF})`, AT_DZ: DZ.toFixed(1), AT_TW: TW, AT_SPAN: n };
  }
  grow(blit) {
    const S = this.max, W = !this.rt ? S / 2 : this.H < S ? this.W : S, H = !this.rt ? S / 4 : this.H < S ? this.H * 2 : S; if (W === this.W && H === this.H) return false;
    const rt = new THREE.WebGLRenderTarget(W, H, { count: 2, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 }), r = this.r, c = r.getRenderTarget(); rt.textures.forEach(t => { t.anisotropy = 4; });
    r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.setRenderTarget(c); if (this.rt) { blit(this.rt, rt, 0, 0, 0, 0, this.W, this.H); this.rt.dispose(); }
    for (let y = H - this.tile; y >= 0; y -= this.tile) for (let x = W - this.tile; x >= 0; x -= this.tile) if (x >= this.W || y >= this.H) this.free.push([x, y]);
    this.rt = rt; this.W = W; this.H = H; this.uniforms.uAt.value = rt.textures[0]; this.uniforms.uAtM.value = rt.textures[1]; this.uniforms.uAtS.value.set(1 / W, 1 / H); return true;
  }
  // baldosa de una cara (la crea si hace falta)
  get(a, c, blit, light) {
    const k = a + ',' + c.join(); let t = this.tiles.get(k); if (t || !blit) return t || null; const e = a >> 1, k8 = i => i === e ? DZ : 1, q = c.map((v, i) => v - this.min[i] * k8(i)), D = this.dim.map((v, i) => v * k8(i)); if (q.some((v, i) => v < 0 || v >= D[i])) return null;
    if (!this.free.length && !this.grow(blit)) { this.full = true; return null; } const [x, y] = this.free.pop(); t = { k, a, c: [...c], x, y }; this.tiles.set(k, t);
    const i = (this.span * a + q[0] + D[0] * (q[1] + D[1] * q[2])) * 4; this.data[i] = x / this.tile; this.data[i + 1] = y / this.tile; this.data[i + 2] = Math.min(255, Math.sqrt((light?.(t) || 0) / 16) * 255); this.data[i + 3] = 255; this.table.needsUpdate = true; this.uniforms.uAtOn.value = 1; return t;
  }
  // caras y cubos que toca un rectángulo de un plano
  cover(s, b, make, light) {
    const P = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([x, y]) => s.toWorld(x, y).toArray().map((v, i) => v + OFF[i])), n = s.n.toArray(), out = []; let any = false; const top = Math.max(...n.map(Math.abs));
    for (let e = 0; e < 3; e++) { const w = Math.abs(n[e]); if (w < .55 && w < top) continue; const a = e * 2 + (n[e] < 0 ? 1 : 0), g = this.gut / this.inner, lo = [], hi = []; for (let i = 0; i < 3; i++) { const z = i === e, v = P.map(p => z ? p[i] * DZ : p[i]), m = z ? 0 : g; lo[i] = Math.floor(Math.min(...v) - m); hi[i] = Math.floor(Math.max(...v) + m); } if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 160) continue;
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const t = this.get(a, [x, y, z], make, light); if (t) { out.push(t); any = true; } } }
    return out;
  }
  // píxel del plano → píxel del atlas, como matriz
  matrix(s, t, m) { const [i, j] = PLANE[t.a], o = s.o.toArray(), u = s.u.toArray(), v = s.v.toArray(), k = this.inner / s.ppm, f = e => (o[e] + OFF[e] - t.c[e]) * this.inner + this.gut; return m.set(u[i] * k, v[i] * k, f(i) + t.x, u[j] * k, v[j] * k, f(j) + t.y, 0, 0, 1); }
  // profundidad dentro de la capa y sus vecinas, de 0 a 1
  depth(s, t, d) { const e = t.a >> 1, k = DZ / 3; return d.set(s.u.getComponent(e) / s.ppm * k, s.v.getComponent(e) / s.ppm * k, (s.o.getComponent(e) + OFF[e]) * k + (1 - t.c[e]) / 3, 1); }
  at(p, n) { const q = p.toArray().map((v, i) => v + OFF[i]), m = n.toArray(), e = m.map(Math.abs).indexOf(Math.max(...m.map(Math.abs))), a = e * 2 + (m[e] < 0 ? 1 : 0), z = q[e] * DZ, c = q.map(Math.floor), f = Math.floor(z), get = k => { c[e] = k; return this.get(a, c); }, t = get(f) || get(z - f > .5 ? f + 1 : f - 1); if (!t) return null; const [i, j] = PLANE[t.a]; return { x: t.x + this.gut + (q[i] - t.c[i]) * this.inner, y: t.y + this.gut + (q[j] - t.c[j]) * this.inner }; }
  center(t) { return new THREE.Vector3(...t.c.map((v, i) => (v + .5) / (i === t.a >> 1 ? DZ : 1) - OFF[i])); }
  dispose() { this.rt?.dispose(); this.table.dispose(); this.none.dispose(); this.rt = null; this.tiles.clear(); }
}
