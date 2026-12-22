// Proyección del spray. El trazo se dibuja en un plano que mira al ojo y desde ahí se proyecta sobre todo lo que
// se ve debajo: dos paredes de una esquina, el marco, el cristal y la puerta de un coche… con una sola pasada continua.
import * as THREE from 'three';
import { OFF, PLANE, TS, DZ } from './atlas.js';

export class Lens {
  // E: desde dónde se mira · dir: hacia dónde · D: distancia a la que las medidas son reales · per: 1 en perspectiva, 0 recto (plantillas)
  constructor(E, dir, D, right, ppm = 600, per = 1) {
    this.lens = this.free = true; this.E = E.clone(); this.w = dir.clone().normalize(); this.n = this.w.clone().negate(); this.D = D; this.ppm = ppm; this.per = per; this.key = 'lente';
    this.u = right.clone().addScaledVector(this.w, -right.dot(this.w)); if (this.u.lengthSq() < 1e-4) this.u.set(this.w.y, this.w.z, this.w.x).cross(this.w); this.u.normalize(); this.v = this.n.clone().cross(this.u).normalize(); this.o = this.E.clone().addScaledVector(this.w, D); this.hit = null;
  }
  toPx(p, out) { const d = p.clone().sub(this.E), k = this.ppm * (this.per ? this.D / Math.max(.02, d.dot(this.w)) : 1); out.x = d.dot(this.u) * k; out.y = d.dot(this.v) * k; return out; }
  toWorld(x, y) { return this.o.clone().addScaledVector(this.u, x / this.ppm).addScaledVector(this.v, y / this.ppm); }
  ray(x, y) { return this.per ? this.toWorld(x, y).sub(this.E).normalize() : this.w.clone(); }
  // el punto del último plano tocado que hay bajo un píxel
  on(x, y) { const h = this.hit; if (!h) return null; const r = this.ray(x, y), k = r.dot(h.n); if (Math.abs(k) < .08) return h.p; const o = this.per ? this.E : this.toWorld(x, y); return o.clone().addScaledVector(r, h.p.clone().sub(o).dot(h.n) / k); }
}

// recorta un polígono por k·p + d ≥ 0
const cut = (P, f) => { const n = P.length, out = []; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], x = f(a), y = f(b); if (x >= 0) out.push(a); if (x >= 0 !== y >= 0) { const t = x / (x - y); out.push(a.map((v, k) => v + (b[k] - v) * t)); } } return out; };
const MAXT = 26000, ZB = 96;

// Junta los triángulos que caen dentro del abanico: con ellos se hace el mapa de lo que se ve y se sabe qué baldosas tocan
export class Gather {
  constructor() { this.soup = new Float32Array(MAXT * 9); this.n = 0; this.cells = new Map(); this.pl = Array.from({ length: 6 }, () => [0, 0, 0, 0]); this.zb = new Float32Array(ZB * ZB); }
  run(W, L, b, near, far) {
    const { E, u, v, w } = L, s = 1 / (L.ppm * (L.per ? L.D : 1)), X0 = b[0] * s, Y0 = b[1] * s, X1 = b[2] * s, Y1 = b[3] * s, per = L.per, pl = this.pl; this.L = L; this.b = b; this.n = 0; this.cells.clear(); this.tan = [X0, Y0, X1, Y1]; this.zb.fill(0); this.sx = ZB / (X1 - X0); this.sy = ZB / (Y1 - Y0); this.near = near; this.far = far;
    const set = (i, t, k, q, c) => { const p = pl[i]; p[0] = t.x * k + w.x * q; p[1] = t.y * k + w.y * q; p[2] = t.z * k + w.z * q; p[3] = -(E.x * p[0] + E.y * p[1] + E.z * p[2]) + c; };
    set(0, u, 1, -X0 * per, -X0 * (1 - per)); set(1, u, -1, X1 * per, X1 * (1 - per)); set(2, v, 1, -Y0 * per, -Y0 * (1 - per)); set(3, v, -1, Y1 * per, Y1 * (1 - per)); set(4, w, 1, 0, -near); set(5, w, -1, 0, far);
    const inside = B => { const a = B.min, c = B.max; for (let i = 0; i < 6; i++) { const p = pl[i]; if ((p[0] > 0 ? c.x : a.x) * p[0] + (p[1] > 0 ? c.y : a.y) * p[1] + (p[2] > 0 ? c.z : a.z) * p[2] + p[3] < 0) return 0; } return 1; };
    for (const s of W.surfaces) { s.z0 = 9; s.z1 = -9; }
    for (const m of W.solid) {
      const g = m.geometry; if (!g.boundsTree) continue; if (!g.boundingBox) g.computeBoundingBox(); if (!inside(g.boundingBox)) continue; const ix = g.index.array, ps = g.attributes.position.array, two = m.material.side === THREE.DoubleSide, S = m.userData.surface, gl = m.userData.glass;
      g.boundsTree.shapecast({ intersectsBounds: inside, intersectsRange: (o, c) => { for (let i = o * 3, e = (o + c) * 3; i < e; i += 3) this.tri(ps, ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3, two, S, gl); return false; } });
    }
    return this;
  }
  tri(p, a, b, c, two, S, gl) {
    const L = this.L, E = L.E, w = L.w, pl = this.pl, ax = p[a], ay = p[a + 1], az = p[a + 2], bx = p[b], by = p[b + 1], bz = p[b + 2], cx = p[c], cy = p[c + 1], cz = p[c + 2];
    for (let i = 0; i < 6; i++) { const q = pl[i]; if (ax * q[0] + ay * q[1] + az * q[2] + q[3] < 0 && bx * q[0] + by * q[1] + bz * q[2] + q[3] < 0 && cx * q[0] + cy * q[1] + cz * q[2] + q[3] < 0) return; }
    let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); const l = Math.hypot(nx, ny, nz); if (l < 1e-12) return; nx /= l; ny /= l; nz /= l;
    const f = L.per ? nx * (ax - E.x) + ny * (ay - E.y) + nz * (az - E.z) : nx * w.x + ny * w.y + nz * w.z; if (f >= 0) { if (!two) return; nx = -nx; ny = -ny; nz = -nz; }
    if (this.n < MAXT) this.soup.set([ax, ay, az, bx, by, bz, cx, cy, cz], this.n++ * 9);
    let P = [[ax, ay, az], [bx, by, bz], [cx, cy, cz]]; for (let i = 0; i < 6 && P.length; i++) { const q = pl[i]; P = cut(P, v => v[0] * q[0] + v[1] * q[1] + v[2] * q[2] + q[3]); } if (P.length < 3) return; this.fill(P, nx, ny, nz);
    // lo que es muro principal va a su propio lienzo
    let main = true; if (S && nx * S.n.x + ny * S.n.y + nz * S.n.z > .5) {
      const dot = (v, a) => (v[0] - S.o.x) * a.x + (v[1] - S.o.y) * a.y + (v[2] - S.o.z) * a.z; let R = P, all = true; for (const v of P) { const X = dot(v, S.u), Y = dot(v, S.v); if (X < 0 || Y < 0 || X > S.w || Y > S.h) { all = false; break; } }
      if (!all) R = cut(cut(cut(cut(P, v => dot(v, S.u)), v => S.w - dot(v, S.u)), v => dot(v, S.v)), v => S.h - dot(v, S.v)); if (R.length > 2) { let z0 = 9, z1 = -9; for (const v of R) { const z = dot(v, S.n); if (z < z0) z0 = z; if (z > z1) z1 = z; } if (z0 > -S.depth && z1 < S.depth) { if (z0 < S.z0) S.z0 = z0; if (z1 > S.z1) S.z1 = z1; if (all) { if (!gl) return; main = false; } } }
    }
    const gx = Math.abs(nx), gy = Math.abs(ny), gz = Math.abs(nz), e = gx >= gy && gx >= gz ? 0 : gy >= gz ? 1 : 2, A = e * 2 + ((e ? e > 1 ? nz : ny : nx) < 0 ? 1 : 0), [i, j] = PLANE[A], M = .0065, K = 1 / TS, FA = gl ? main ? [A, A + 6] : [A + 6] : [A];
    const span = (Q, k, m) => { let lo = 1e9, hi = -1e9; for (const v of Q) { const q = v[k] + OFF[k]; if (q < lo) lo = q; if (q > hi) hi = q; } return [lo - m, hi + m]; }, I = span(P, i, M), J = span(P, j, M), i0 = Math.floor(I[0] * K), i1 = Math.floor(I[1] * K), j0 = Math.floor(J[0] * K), j1 = Math.floor(J[1] * K); if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) return;
    for (let x = i0; x <= i1; x++) for (let y = j0; y <= j1; y++) {
      let Q = P; if (i1 > i0) { const l0 = x * TS - M - OFF[i], h0 = (x + 1) * TS + M - OFF[i]; Q = cut(cut(Q, v => v[i] - l0), v => h0 - v[i]); } if (j1 > j0 && Q.length) { const l0 = y * TS - M - OFF[j], h0 = (y + 1) * TS + M - OFF[j]; Q = cut(cut(Q, v => v[j] - l0), v => h0 - v[j]); } if (Q.length < 3) continue;
      const Z = span(Q, e, .012), z0 = Math.floor(Z[0] * DZ), z1 = Math.floor(Z[1] * DZ); let ar = 0, X = 0, Y = 0, C = 0; for (let k = 1; k < Q.length - 1; k++) { const q = Q[0], r = Q[k], t = Q[k + 1]; ar += Math.abs((r[i] - q[i]) * (t[j] - q[j]) - (r[j] - q[j]) * (t[i] - q[i])); } for (const q of Q) { X += q[0]; Y += q[1]; C += q[2]; } const n = Q.length, m = [X / n, Y / n, C / n];
      const R = [1e9, 1e9, -1e9, -1e9]; for (const q of Q) { const dx = q[0] - E.x, dy = q[1] - E.y, dz = q[2] - E.z, k = L.ppm * (L.per ? L.D / Math.max(.02, dx * w.x + dy * w.y + dz * w.z) : 1), px = (dx * L.u.x + dy * L.u.y + dz * L.u.z) * k, py = (dx * L.v.x + dy * L.v.y + dz * L.v.z) * k; if (px < R[0]) R[0] = px; if (py < R[1]) R[1] = py; if (px > R[2]) R[2] = px; if (py > R[3]) R[3] = py; }
      // superficie que cae de verdad en la celda, sin contar los márgenes: decide si merece baldosa propia
      const I2 = i1 > i0 || I[0] < x * TS || I[1] > (x + 1) * TS ? span(Q, i, 0) : null, J2 = j1 > j0 || J[0] < y * TS || J[1] > (y + 1) * TS ? span(Q, j, 0) : null, real = (!I2 || (I2[1] > x * TS + .001 && I2[0] < (x + 1) * TS - .001)) && (!J2 || (J2[1] > y * TS + .001 && J2[0] < (y + 1) * TS - .001));
      for (let z = z0; z <= z1; z++) { const k3 = [0, 0, 0]; k3[i] = x; k3[j] = y; k3[e] = z; for (const A of FA) { const k = A + ',' + k3.join(); let o = this.cells.get(k); if (!o) this.cells.set(k, o = { k, a: A, c: k3, q: [], ar: 0, r: [...R], far: Math.max(1e-4, ((m[0] - E.x) ** 2 + (m[1] - E.y) ** 2 + (m[2] - E.z) ** 2) * 1.2e-5) }); else { const r = o.r; if (R[0] < r[0]) r[0] = R[0]; if (R[1] < r[1]) r[1] = R[1]; if (R[2] > r[2]) r[2] = R[2]; if (R[3] > r[3]) r[3] = R[3]; }
        if (real && Z[1] - .012 > z / DZ && Z[0] + .012 < (z + 1) / DZ) o.ar += ar * .5;
        if (o.q.length < 4) o.q.push({ ar, m, Q }); else { let s = 0; for (let h = 1; h < 4; h++) if (o.q[h].ar < o.q[s].ar) s = h; if (o.q[s].ar < ar) o.q[s] = { ar, m, Q }; } } }
    }
  }
  // mapa pequeño de profundidad en memoria: dice al momento qué se ve sin lanzar rayos (guarda 1/z, o lejos − z en recto)
  fill(P, nx, ny, nz) {
    const L = this.L, { E, u, v, w } = L, per = L.per, [X0, Y0] = this.tan, sx = this.sx, sy = this.sy, zb = this.zb, a = nx * u.x + ny * u.y + nz * u.z, b = nx * v.x + ny * v.y + nz * v.z, c = nx * w.x + ny * w.y + nz * w.z, p = P[0], d = nx * (p[0] - E.x) + ny * (p[1] - E.y) + nz * (p[2] - E.z); if (Math.abs(per ? d : c) < 1e-6) return;
    const n = P.length, X = this.fx ||= new Float64Array(24), Y = this.fy ||= new Float64Array(24); if (n > 24) return; let y0 = 1e9, y1 = -1e9; for (let i = 0; i < n; i++) { const q = P[i], x = q[0] - E.x, y = q[1] - E.y, z = q[2] - E.z, h = per ? 1 / (x * w.x + y * w.y + z * w.z) : 1; X[i] = ((x * u.x + y * u.y + z * u.z) * h - X0) * sx; Y[i] = ((x * v.x + y * v.y + z * v.z) * h - Y0) * sy; if (Y[i] < y0) y0 = Y[i]; if (Y[i] > y1) y1 = Y[i]; }
    const ka = per ? a / d / sx : a / c / sx, kb = per ? b / d : b / c, k0 = per ? c / d : this.far - d / c;
    for (let r = Math.max(0, Math.ceil(y0 - .5)), e = Math.min(ZB - 1, Math.floor(y1 - .5)); r <= e; r++) {
      const y = r + .5; let l = 1e9, h = -1e9; for (let i = 0; i < n; i++) { const j = i + 1 < n ? i + 1 : 0, p = Y[i], q = Y[j]; if (p <= y === q <= y) continue; const x = X[i] + (X[j] - X[i]) * (y - p) / (q - p); if (x < l) l = x; if (x > h) h = x; }
      const i0 = Math.max(0, Math.ceil(l - .5)), i1 = Math.min(ZB - 1, Math.floor(h - .5)); let f = k0 + kb * (y / sy + Y0) + ka * ((i0 + .5) + X0 * sx); for (let i = i0, o = r * ZB + i0; i <= i1; i++, o++, f += ka) if (f > zb[o]) zb[o] = f;
    }
  }
  // profundidad vista en la dirección de un punto y la del propio punto · se lee en el centro del píxel
  probe(x, y, z) {
    const L = this.L, E = L.E, w = L.w, dx = x - E.x, dy = y - E.y, dz = z - E.z, q = dx * w.x + dy * w.y + dz * w.z, h = L.per ? 1 / Math.max(.02, q) : 1, i = Math.floor(((dx * L.u.x + dy * L.u.y + dz * L.u.z) * h - this.tan[0]) * this.sx), j = Math.floor(((dx * L.v.x + dy * L.v.y + dz * L.v.z) * h - this.tan[1]) * this.sy); if (i < 0 || j < 0 || i >= ZB || j >= ZB) return null;
    const f = this.zb[j * ZB + i]; return { z: q, s: f <= 0 ? 1e4 : L.per ? 1 / f : this.far - f, X: (i + .5) / this.sx + this.tan[0], Y: (j + .5) / this.sy + this.tan[1] };
  }
  // punto real que se ve en ese píxel
  spot(o, V) { const L = this.L, k = L.per ? o.s : 1; return V.copy(L.E).addScaledVector(L.w, o.s).addScaledVector(L.u, o.X * k).addScaledVector(L.v, o.Y * k); }
  sees(o) { for (const { m, Q } of o.q) { let r = this.probe(...m); if (r && r.z <= r.s + .02 + .012 * r.z) return true; for (const f of [.12, .5]) for (const v of Q) { r = this.probe(v[0] + (m[0] - v[0]) * f, v[1] + (m[1] - v[1]) * f, v[2] + (m[2] - v[2]) * f); if (r && r.z <= r.s + .02 + .012 * r.z) return true; } } return false; }
  // trozo de un muro plano que cae dentro del abanico, en píxeles de ese muro
  rect(q, z = 0) {
    const L = this.L, f = L.per ? L.E.clone().sub(q.o).dot(q.n) : -L.w.dot(q.n); if (f <= .01) return null; const w = q.w, h = q.h, at = (x, y) => [q.o.x + q.u.x * x + q.v.x * y + q.n.x * z, q.o.y + q.u.y * x + q.v.y * y + q.n.y * z, q.o.z + q.u.z * x + q.v.z * y + q.n.z * z]; let P = [at(0, 0), at(w, 0), at(w, h), at(0, h)];
    for (let i = 0; i < 6 && P.length; i++) { const p = this.pl[i]; P = cut(P, v => v[0] * p[0] + v[1] * p[1] + v[2] * p[2] + p[3]); } if (P.length < 3) return null; const r = [1e9, 1e9, -1e9, -1e9], t = {}, V = new THREE.Vector3(), m = [0, 0, 0];
    for (const v of P) { q.toPx(V.fromArray(v), t); r[0] = Math.min(r[0], t.x); r[1] = Math.min(r[1], t.y); r[2] = Math.max(r[2], t.x); r[3] = Math.max(r[3], t.y); for (let k = 0; k < 3; k++) m[k] += v[k] / P.length; } return { r, m, Q: P };
  }
}

// Relieve de un muro principal (chapa ondulada, costado curvo del tren…): altura real de cada punto sobre su plano. Se calcula una vez
let bM, bS, bC; export function bump(S, solid, r) {
  if (S.hR) return S.hR; const k = Math.min(200, 4096 / S.w, 4096 / S.h), W = Math.ceil(S.w * k), H = Math.ceil(S.h * k), P = [];
  for (const m of solid) { if (m.userData.surface !== S) continue; const ix = m.geometry.index.array, p = m.geometry.attributes.position.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(); for (let i = 0; i < ix.length; i += 3) { a.fromArray(p, ix[i] * 3).sub(S.o); b.fromArray(p, ix[i + 1] * 3).sub(S.o); c.fromArray(p, ix[i + 2] * 3).sub(S.o); if (n.copy(b).sub(a).cross(c.clone().sub(a)).normalize().dot(S.n) < .5) continue; for (const q of [a, b, c]) P.push(q.dot(S.u) / S.w, q.dot(S.v) / S.h, q.dot(S.n)); } }
  if (!bM) { bM = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { d: { value: 1 } }, vertexShader: 'precision highp float;in vec3 position;uniform float d;out float z;void main(){z=position.z;gl_Position=vec4(position.xy*2.-1.,-z/d*.98,1.);}', fragmentShader: 'precision highp float;in float z;layout(location=0) out vec4 o;void main(){o=vec4(z,0.,0.,1.);}' })); bM.frustumCulled = false; bS = new THREE.Scene(); bS.add(bM); bC = new THREE.Camera(); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); bM.geometry = g; bM.material.uniforms.d.value = S.depth; const t = S.hR = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: true, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), was = r.getRenderTarget(), ac = r.autoClear, cc = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(); r.autoClear = false; r.setRenderTarget(t); r.setClearColor(new THREE.Color().setRGB(-99, 0, 0), 1); r.clear(); r.render(bS, bC); r.setRenderTarget(was); r.setClearColor(cc, al); r.autoClear = ac; g.dispose(); return t;
}
// qué se ve desde el ojo y cuánto llega: oclusión por mapa de profundidad y desvanecido con la distancia
export const ZN = 512;
export const AIR = `
uniform vec3 uLe,uLu,uLv,uLw,uLr;uniform vec4 uLb;uniform sampler2D uZ;uniform float uSee,uTol;
float zAt(ivec2 i){float v=texelFetch(uZ,clamp(i,ivec2(0),ivec2(${ZN - 1})),0).r;return v<=0.?1e4:v;}
vec3 lens(vec3 P){vec3 d=P-uLe;float z=dot(d,uLw);return vec3(vec2(dot(d,uLu),dot(d,uLv))/mix(1.,max(z,.02),uLr.z),z);}
float air(vec3 l){if(uSee<.5)return 1.;if(l.z<.02)return 0.;vec2 t=(l.xy-uLb.xy)*uLb.zw;if(any(lessThan(t,vec2(-.01)))||any(greaterThan(t,vec2(1.01))))return 0.;
  t=t*${ZN}.-.5;ivec2 i=ivec2(floor(t));vec2 f=t-vec2(i);float b=l.z-uTol-.012*l.z;vec4 s=step(vec4(b),vec4(zAt(i),zAt(i+ivec2(1,0)),zAt(i+ivec2(0,1)),zAt(i+1)));
  return mix(mix(s.x,s.y,f.x),mix(s.z,s.w,f.x),f.y)*(1.-smoothstep(uLr.x,uLr.y,l.z));}`;

// matriz píxel de la lente → recorte del lienzo destino, atravesando el plano del muro (con perspectiva)
export function homography(T, L, q, z) {
  const o = q.o.clone().addScaledVector(q.n, z), k = 1 / L.ppm, a = 2 / q.W * q.ppm, b = 2 / q.H * q.ppm; if (L.per) { const e = L.E.clone().sub(o), N = -e.dot(q.n), eu = e.dot(q.u), ev = e.dot(q.v), f = t => [L.u.dot(t) * k, L.v.dot(t) * k, L.w.dot(t) * L.D], n = f(q.n).map(v => v / N), U = f(q.u), V = f(q.v), row = (R, c, s) => R.map((v, i) => (v + c * n[i]) * s - n[i]); return T.set(...row(U, eu, a), ...row(V, ev, b), ...n); }
  const r = L.w.dot(q.n), row = (t, s) => { const d = t.clone().addScaledVector(q.n, -L.w.dot(t) / r); return [L.u.dot(d) * k * s, L.v.dot(d) * k * s, L.o.clone().sub(o).dot(d) * s - 1]; }; return T.set(...row(q.u, a), ...row(q.v, b), 0, 0, 1);
}
