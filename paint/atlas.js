// Lienzo para todo lo que no es un muro principal: suelo, techo, columnas, muebles, coches…
// El mundo se divide en celdas de medio metro; cada cara pintada de una celda recibe una baldosa del atlas, una por capa de 12,5 cm
// de profundidad (así un banco no comparte pintura con la pared de atrás). Una tabla de dispersión dice al material dónde está cada una: sin límites de sitio.
import * as THREE from 'three';

export const TS = .5, DZ = 8, OFF = [.37, .29, .41];   // desfase de la rejilla: evita que un muro caiga justo en un borde
export const PLANE = [[2, 1], [2, 1], [0, 2], [0, 2], [0, 1], [0, 1]];   // ejes del mundo que usa cada cara
PLANE.push(...PLANE); export const AX = a => a % 6 >> 1;   // caras 6-11: lo que se ve de la pintura de un cristal desde el otro lado (la primera mano, no la última)
const BITS = 14, SIZE = 1 << BITS, TW = 256, GN = 8, GS = 'layout(location=0) out vec4 oC;';
const key32 = (a, c) => { const [i, j] = PLANE[a]; return ((a % 6 + 1 << 29) | ((c[i] + 256 & 511) << 20) | ((c[j] + 256 & 511) << 11) | (c[AX(a)] + (a > 5 ? 0 : 1024) & 2047)) >>> 0; };

// Plano provisional sobre el que se apoya un chorreo, una plantilla o un cartón
export class Chart {
  constructor(p, n, u, ppm) { this.free = true; this.o = p.clone(); this.n = n.clone().normalize(); this.u = u.clone().addScaledVector(this.n, -u.dot(this.n)).normalize(); this.v = this.n.clone().cross(this.u).normalize(); this.ppm = ppm; this.name = 'Esta zona'; }
  toPx(p, out) { const d = p.clone().sub(this.o); out.x = d.dot(this.u) * this.ppm; out.y = d.dot(this.v) * this.ppm; return out; }
  toWorld(x, y, z = 0) { return this.o.clone().addScaledVector(this.u, x / this.ppm).addScaledVector(this.v, y / this.ppm).addScaledVector(this.n, z); }
}

export class Atlas {
  constructor(renderer, { tile = 256, max = 8192 } = {}) {
    this.r = renderer; this.key = '@'; this.tile = tile; this.gut = tile / 32; this.inner = tile - this.gut * 2; this.ppm = this.inner / TS; this.max = max; this.eye = new THREE.Vector3();
    this.data = new Uint32Array(SIZE * 2); this.table = new THREE.DataTexture(this.data, TW, SIZE / TW, THREE.RGIntegerFormat, THREE.UnsignedIntType); this.table.internalFormat = 'RG32UI'; this.table.needsUpdate = true;
    this.tiles = new Map(); this.cold = new Map(); this.free = []; this.minis = []; this.dirty = new Set(); this.pend = new Set(); this.ram = new Map(); this.epoch = 0; this.W = this.H = 0; this.rt = null; this.none = new THREE.DataTexture(new Uint8Array(4), 1, 1); this.none.needsUpdate = true;
    this.uniforms = { uAt: { value: this.none }, uAtM: { value: this.none }, uAtT: { value: this.table }, uAtS: { value: new THREE.Vector2(1, 1) }, uAtOn: { value: 0 } };
    this.defs = { AT_TILE: tile.toFixed(1), AT_GUT: this.gut.toFixed(1), AT_IN: this.inner.toFixed(1), AT_OFF: `vec3(${OFF})`, AT_DZ: DZ.toFixed(1), AT_K: (1 / TS).toFixed(1), AT_TW: TW, AT_SH: `${32 - BITS}u`, AT_MASK: `${SIZE - 1}u` };
    this.gm = new Map(); this.gn = 0;
  }
  // ── Tabla ──
  put(t) { const k = key32(t.a, t.c); let h = Math.imul(k, 2654435761) >>> 32 - BITS; while (this.data[h * 2] && this.data[h * 2] !== k) h = h + 1 & SIZE - 1; this.data[h * 2] = k; this.data[h * 2 + 1] = (t.x / 64 | t.y / 64 << 7 | (t.mini ? 1 << 14 : 0) | t.lum << 16) >>> 0; this.table.needsUpdate = true; this.uniforms.uAtOn.value = 1; }
  redo() { this.data.fill(0); for (const t of this.tiles.values()) this.put(t); this.table.needsUpdate = true; }
  grow(blit) {
    const S = this.max, W = !this.rt ? S / 2 : this.H < S ? this.W : S, H = !this.rt ? S / 4 : this.H < S ? this.H * 2 : S; if (W === this.W && H === this.H) return false;
    const rt = new THREE.WebGLRenderTarget(W, H, { count: 2, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 }), r = this.r, c = r.getRenderTarget(); rt.textures.forEach(t => { t.anisotropy = 4; });
    r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.setRenderTarget(c); if (this.rt) { blit(this.rt, rt, 0, 0, 0, 0, this.W, this.H); this.rt.dispose(); }
    // al llegar al tamaño máximo, una franja queda para copias reducidas de lo que está lejos
    const last = W === S && H === S, T = this.tile, m = T / 2, top = last ? S - S / 8 : H; for (let y = top - T; y >= 0; y -= T) for (let x = W - T; x >= 0; x -= T) if (x >= this.W || y >= this.H) this.free.push([x, y]);
    if (last) { for (let y = S - m; y >= top; y -= m) for (let x = S - m; x >= this.W; x -= m) this.minis.push([x, y]); }
    this.rt = rt; this.W = W; this.H = H; this.uniforms.uAt.value = rt.textures[0]; this.uniforms.uAtM.value = rt.textures[1]; this.uniforms.uAtS.value.set(1 / W, 1 / H); return true;
  }
  // un hueco reutilizado se entrega limpio
  blank(x, y) { const r = this.r, rt = this.rt, c = r.getRenderTarget(), al = r.getClearAlpha(); rt.scissor.set(x, y, this.tile, this.tile); rt.scissorTest = true; rt.textures.forEach(t => { t.generateMipmaps = false; }); r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.setRenderTarget(c); rt.scissorTest = false; rt.scissor.set(0, 0, this.W, this.H); rt.textures.forEach(t => { t.generateMipmaps = true; }); r.setClearAlpha(al); }
  dist(t) { return this.center(t).distanceTo(this.eye); }
  // hace sitio: lo más lejano que ya está guardado pasa a copia reducida; si todo está sin guardar, primero se copia a memoria. Nunca se niega a pintar
  room(blit) {
    if (this.free.length || this.grow(blit)) return true; const far = () => { let f = null, best = -1; for (const t of this.tiles.values()) if (!t.mini && !t.part && t.e !== this.epoch && !this.dirty.has(t.k) && (!t.ref || this.ram.has(t.k))) { const d = this.dist(t); if (d > best) { best = d; f = t; } } return f; };
    let t = far(); if (!t && this.lift && this.ram.size < 420) { const L = [...this.tiles.values()].filter(t => !t.mini && !t.part && t.e !== this.epoch).sort((a, b) => this.dist(b) - this.dist(a)).slice(0, 16); if (L.length) { this.lift(L).forEach((d, i) => { const k = L[i].k; if (this.dirty.delete(k)) this.pend.add(k); this.ram.set(k, d); }); t = far(); } }
    if (!t) return false; this.demote(t, blit); return true;
  }
  demote(t, blit) {
    const old = [t.x, t.y]; if (!this.minis.length) { let far = null, best = -1; for (const q of this.tiles.values()) if (q.mini) { const d = this.dist(q); if (d > best) { best = d; far = q; } } if (far && best > this.dist(t)) this.sleep(far); }
    const m = this.minis.pop(); if (!m) { this.sleep(t); return; } const h = this.tile / 2; blit(this.rt, this.rt, old[0], old[1], m[0], m[1], h, h, 2); t.x = m[0]; t.y = m[1]; t.mini = true; this.free.push(old); this.redo();
  }
  sleep(t) { (t.mini ? this.minis : this.free).push([t.x, t.y]); this.tiles.delete(t.k); this.cold.set(t.k, t); t.x = t.y = -1; this.redo(); }
  drop(t) { if (t.x >= 0) (t.mini ? this.minis : this.free).push([t.x, t.y]); this.tiles.delete(t.k); this.cold.delete(t.k); this.dirty.delete(t.k); this.ram.delete(t.k); this.redo(); }
  // la que se pide vuelve a tamaño completo: su pintura sale de memoria o, si no, se carga y se mete por debajo de lo nuevo
  raise(t, blit) {
    t.e = this.epoch; if (t.x >= 0 && !t.mini) return true; if (!this.room(blit)) return false; const [x, y] = this.free.pop(); this.blank(x, y); if (t.mini) this.minis.push([t.x, t.y]); t.x = x; t.y = y; t.mini = false; t.lum ??= this.shine(t); this.cold.delete(t.k); this.tiles.set(t.k, t); this.redo();
    if (!this.quiet) { if (this.ram.has(t.k)) { const d = this.ram.get(t.k); if (d) this.fill?.(t, d); } else if (this.load) { t.part = true; this.load(t); } } return true;
  }
  // las que conviene recuperar porque ya se ven de cerca
  get low() { return this.W >= this.max && this.H >= this.max && this.free.length < 90; }
  near(R = 5) { if (!this.cold.size && !this.minis.length && this.W < this.max) return []; const l = []; let far = this.free.length ? 1e9 : 0; if (!far) for (const t of this.tiles.values()) if (!t.mini && !t.ref) far = Math.max(far, this.dist(t)); for (const m of [this.tiles, this.cold]) for (const t of m.values()) if (t.mini || t.x < 0) { const d = this.dist(t); if (d < R && d < far - .7) l.push([d, t]); } return l.sort((a, b) => a[0] - b[0]).slice(0, 6).map(q => q[1]); }
  // baldosa de una cara (la crea si hace falta)
  get(a, c, blit, light) {
    const k = a + ',' + c.join(); let t = this.tiles.get(k) || this.cold.get(k); if (t && t.x >= 0 && !t.mini) { t.e = this.epoch; return t; } if (!blit) return t && t.x >= 0 ? t : null; if (t) return this.raise(t, blit) ? t : null; const [i, j] = PLANE[a]; if (Math.abs(c[i]) > 250 || Math.abs(c[j]) > 250 || Math.abs(c[AX(a)]) > 510) return null;
    if (this.tiles.size > SIZE * .7 || !this.room(blit)) { this.full = true; return null; } const [x, y] = this.free.pop(); this.blank(x, y); t = { k, a, c: [...c], x, y, ref: 0, e: this.epoch, nw: true }; this.tiles.set(k, t); t.lum = this.shine(t, light); this.put(t); return t;
  }
  shine(t, f = this.light) { return Math.min(255, Math.sqrt((f?.(t, this.plane(t)) || 0) / 16) * 255) | 0; }
  // baldosas que toca un rectángulo de un plano (chorreos)
  cover(s, b, make, light, back = 0) {
    const P = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([x, y]) => s.toWorld(x, y).toArray().map((v, i) => v + OFF[i])), n = s.n.toArray(), w = n.map(Math.abs), e = w.indexOf(Math.max(...w)), a = e * 2 + (n[e] < 0 ? 1 : 0) + back, out = [], lo = [], hi = [];
    for (let i = 0; i < 3; i++) { const z = i === e, v = P.map(p => p[i] * (z ? DZ : 1 / TS)), m = z ? .09 : .013; lo[i] = Math.floor(Math.min(...v) - m); hi[i] = Math.floor(Math.max(...v) + m); } if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 200) return out;
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const t = this.get(a, [x, y, z], make, light); if (t && !t.mini) out.push(t); }
    return out;
  }
  // píxel del plano → píxel del atlas, como matriz
  matrix(s, t, m) { const [i, j] = PLANE[t.a], o = s.o.toArray(), u = s.u.toArray(), v = s.v.toArray(), k = this.inner / TS / s.ppm, f = e => ((o[e] + OFF[e]) / TS - t.c[e]) * this.inner + this.gut; return m.set(u[i] * k, v[i] * k, f(i) + t.x, u[j] * k, v[j] * k, f(j) + t.y, 0, 0, 1); }
  // profundidad dentro de la capa y sus vecinas, de 0 a 1
  depth(s, t, d) { const e = AX(t.a), k = DZ / 3; return d.set(s.u.getComponent(e) / s.ppm * k, s.v.getComponent(e) / s.ppm * k, (s.o.getComponent(e) + OFF[e]) * k + (1 - t.c[e]) / 3, 1); }
  at(p, n) { const q = p.toArray().map((v, i) => v + OFF[i]), m = n.toArray(), w = m.map(Math.abs), e = w.indexOf(Math.max(...w)), a = e * 2 + (m[e] < 0 ? 1 : 0), z = q[e] * DZ, c = q.map(v => Math.floor(v / TS)), f = Math.floor(z), get = k => { c[e] = k; return this.get(a, c); }, t = get(f) || get(z - f > .5 ? f + 1 : f - 1); if (!t) return null; const [i, j] = PLANE[t.a], h = t.mini ? .5 : 1; return { x: t.x + (this.gut + (q[i] / TS - t.c[i]) * this.inner) * h, y: t.y + (this.gut + (q[j] / TS - t.c[j]) * this.inner) * h }; }
  center(t) { const e = AX(t.a); return new THREE.Vector3(...t.c.map((v, i) => (v + .5) * (i === e ? 1 / DZ : TS) - OFF[i])); }
  plane(t) { const n = new THREE.Vector3().setComponent(AX(t.a), t.a & 1 ? -1 : 1), up = new THREE.Vector3(0, 1, 0); return new Chart(this.center(t), n, Math.abs(n.y) > .5 ? new THREE.Vector3(1, 0, 0) : up.cross(n), this.ppm); }

  // ── Relieve: qué superficie real hay bajo cada téxel de una baldosa (profundidad y normal). Se calcula una vez y se reutiliza ──
  kiln() {
    if (this.gA) return; const T = this.tile;
    const o = { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }; this.gA = new THREE.WebGLRenderTarget(T * GN, T * GN, { ...o, depthBuffer: false }); this.gT = new THREE.WebGLRenderTarget(T, T, { ...o, depthBuffer: true }); this.gs = []; for (let i = 0; i < GN * GN; i++) this.gs.push([i % GN * T, (i / GN | 0) * T]);
    this.gb = new Float32Array(20000 * 18); const G = new THREE.BufferGeometry(), I = new THREE.InterleavedBuffer(this.gb, 6).setUsage(THREE.DynamicDrawUsage); G.setAttribute('position', new THREE.InterleavedBufferAttribute(I, 3, 0)); G.setAttribute('normal', new THREE.InterleavedBufferAttribute(I, 3, 3)); G.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); this.gI = I;
    const u = this.gU = { c: { value: new THREE.Vector3() }, i: { value: new THREE.Vector3() }, j: { value: new THREE.Vector3() }, e: { value: new THREE.Vector3() }, s: { value: 1 }, t: { value: null }, o: { value: new THREE.Vector2() } };
    this.gM = new THREE.Mesh(G, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, side: THREE.DoubleSide, vertexShader: `precision highp float;in vec3 position,normal;uniform vec3 c,i,j,e;out float z;out vec3 n;void main(){vec3 q=position+vec3(${OFF});z=dot(q,e)*${DZ}.-c.z;n=normal;vec2 m=vec2(dot(q,i),dot(q,j))*${(1 / TS).toFixed(1)}-c.xy;gl_Position=vec4((m*${this.inner}.+${this.gut}.)*2./${T}.-1.,0.,1.);}`,
      fragmentShader: `precision highp float;in float z;in vec3 n;uniform float s;${GS}void main(){if(z<-.14||z>1.14)discard;float o=s>0.?z:1.-z;gl_FragDepth=(z>=0.&&z<1.?0.:.5)+.49*(1.-(o+.5)*.5);oC=vec4(z,normalize(n));}` })); this.gM.frustumCulled = false; this.gS = new THREE.Scene(); this.gS.add(this.gM);
    // los bordes se alargan unos téxeles siguiendo su propio plano: sin costuras entre caras
    const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.gD = new THREE.Mesh(tri, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'in vec3 position;void main(){gl_Position=vec4(position,1.);}',
      fragmentShader: `precision highp float;uniform sampler2D t;uniform vec2 o;uniform vec3 i,j,e;${GS}void main(){ivec2 p=ivec2(gl_FragCoord.xy-o);vec4 b=texelFetch(t,p,0);if(dot(b.yzw,b.yzw)<.1){float d=99.;ivec2 h=ivec2(0);for(int y=-4;y<=4;y++)for(int x=-4;x<=4;x++){ivec2 q=p+ivec2(x,y);if(q.x<0||q.y<0||q.x>=${T}||q.y>=${T})continue;vec4 v=texelFetch(t,q,0);float l=float(x*x+y*y);if(l<d&&dot(v.yzw,v.yzw)>.1){d=l;b=v;h=ivec2(x,y);}}if(d<99.)b.x+=(dot(b.yzw,i)*float(h.x)+dot(b.yzw,j)*float(h.y))/max(.3,abs(dot(b.yzw,e)))*sign(dot(b.yzw,e))*${(TS * DZ / this.inner).toFixed(6)};}oC=b;}` })); this.gD.frustumCulled = false; this.gE = new THREE.Scene(); this.gE.add(this.gD); this.gC = new THREE.Camera();
  }
  // un dibujo mínimo con cada efecto del relieve, para que no se estrenen al pintar
  debut() { this.kiln(); const r = this.r, was = r.getRenderTarget(), ac = r.autoClear, U = this.gU; r.autoClear = false; this.gb.fill(0, 0, 18); this.gI.clearUpdateRanges(); this.gI.addUpdateRange(0, 18); this.gI.needsUpdate = true; this.gM.geometry.setDrawRange(0, 3); U.t.value = null; r.setRenderTarget(this.gT); r.render(this.gS, this.gC); U.t.value = this.gT.texture; const A = this.gA; A.viewport.set(0, 0, 1, 1); A.scissor.set(0, 0, 1, 1); A.scissorTest = true; r.setRenderTarget(A); r.render(this.gE, this.gC); r.setRenderTarget(was); r.autoClear = ac; }
  relief(t, solid) {
    let g = this.gm.get(t.k); if (g) { g.n = ++this.gn; return g; } const T = this.tile, r = this.r;
    this.kiln();
    const e = AX(t.a), glass = t.a > 5, s = t.a & 1 ? -1 : 1, [i, j] = PLANE[t.a], m = this.gut / this.inner * TS + .002, B = new THREE.Box3(), F = this.gb; for (let k = 0; k < 3; k++) { const h = k === e ? 1 / DZ : TS, q = k === e ? .02 : m; B.min.setComponent(k, t.c[k] * h - OFF[k] - q); B.max.setComponent(k, (t.c[k] + 1) * h - OFF[k] + q); } let n = 0;
    for (const o of solid) {
      const q = o.geometry; if (!q.boundsTree || (glass && !o.userData.glass) || !B.intersectsBox(q.boundingBox || (q.computeBoundingBox(), q.boundingBox))) continue; const ix = q.index.array, p = q.attributes.position.array, two = o.material.side === THREE.DoubleSide, S = o.userData.surface;
      q.boundsTree.shapecast({ intersectsBounds: b => B.intersectsBox(b) ? 1 : 0, intersectsRange: (st, ct) => { for (let f = st * 3, z = (st + ct) * 3; f < z && n < F.length - 18; f += 3) {
        const a = ix[f] * 3, b = ix[f + 1] * 3, c = ix[f + 2] * 3; let nx = (p[b + 1] - p[a + 1]) * (p[c + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[c + 1] - p[a + 1]), ny = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]), nz = (p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[b + 1] - p[a + 1]) * (p[c] - p[a]); const l = Math.hypot(nx, ny, nz); if (l < 1e-12) continue; nx /= l; ny /= l; nz /= l;
        const x = Math.abs(nx), y = Math.abs(ny), w = Math.abs(nz), d = x >= y && x >= w ? 0 : y >= w ? 1 : 2; if (d !== e) continue; const v = e ? e > 1 ? nz : ny : nx; if (v * s < 0) { if (!two) continue; nx = -nx; ny = -ny; nz = -nz; }
        if (S && !glass && nx * S.n.x + ny * S.n.y + nz * S.n.z > .5) { let all = true; for (const g of [a, b, c]) { const X = p[g] - S.o.x, Y = p[g + 1] - S.o.y, Z = p[g + 2] - S.o.z, U = X * S.u.x + Y * S.u.y + Z * S.u.z, V = X * S.v.x + Y * S.v.y + Z * S.v.z; if (U < 0 || V < 0 || U > S.w || V > S.h || Math.abs(X * S.n.x + Y * S.n.y + Z * S.n.z) >= S.depth) { all = false; break; } } if (all) continue; }
        for (const g of [a, b, c]) { F[n++] = p[g]; F[n++] = p[g + 1]; F[n++] = p[g + 2]; F[n++] = nx; F[n++] = ny; F[n++] = nz; } } return false; } });
    }
    if (!this.gs.length) { let old = null; for (const [k, q] of this.gm) if (!old || q.n < old[1].n) old = [k, q]; this.gm.delete(old[0]); this.gs.push([old[1].x, old[1].y]); } const [x, y] = this.gs.pop(); g = { x, y, n: ++this.gn, tri: n / 18 }; this.gm.set(t.k, g);
    const U = this.gU, u3 = (v, k) => v.set(+(k === 0), +(k === 1), +(k === 2)); U.c.value.set(t.c[i], t.c[j], t.c[e]); u3(U.i.value, i); u3(U.j.value, j); u3(U.e.value, e); U.s.value = s; U.o.value.set(x, y); this.gI.clearUpdateRanges(); if (n) this.gI.addUpdateRange(0, n); this.gI.needsUpdate = true; this.gM.geometry.setDrawRange(0, n / 6);
    const was = r.getRenderTarget(), ac = r.autoClear, al = r.getClearAlpha(); r.autoClear = false; r.setRenderTarget(this.gT); r.setClearColor(0, 0); r.clear(); U.t.value = null; if (n) r.render(this.gS, this.gC); U.t.value = this.gT.texture; const A = this.gA; A.viewport.set(x, y, T, T); A.scissor.set(x, y, T, T); A.scissorTest = true; r.setRenderTarget(A); r.render(this.gE, this.gC); r.setRenderTarget(was); r.autoClear = ac; r.setClearAlpha(al); return g;
  }
  dispose() { this.rt?.dispose(); this.gA?.dispose(); this.gT?.dispose(); this.gM?.geometry.dispose(); this.table.dispose(); this.none.dispose(); this.rt = null; this.tiles.clear(); this.cold.clear(); this.ram.clear(); this.pend.clear(); this.gm.clear(); }
}
