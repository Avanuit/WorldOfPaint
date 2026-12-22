// Plano de choque: qué casillas del suelo ocupa algo entre la rodilla y la cabeza, y cuánto falta desde cada punto hasta lo más cercano.
// Un tablero fino, una barra o una esquina cuentan igual que un muro, cosa que unos pocos rayos no garantizan.
export class Floor {
  constructor(meshes, rects, { floor = 0, lo = .3, hi = 1.65, cell = .04 } = {}) {
    const X = rects.map(r => r[0]), Z = rects.map(r => r[1]), P = .8; this.c = cell; this.x = Math.min(...X) - P; this.z = Math.min(...Z) - P;
    this.W = Math.ceil((Math.max(...rects.map(r => r[2])) + P - this.x) / cell); this.H = Math.ceil((Math.max(...rects.map(r => r[3])) + P - this.z) / cell);
    this.d = new Float32Array(this.W * this.H).fill(1e6); for (const m of meshes) this.add(m, floor + lo, floor + hi); this.spread();
  }
  put(i, j) { if (i >= 0 && j >= 0 && i < this.W && j < this.H) this.d[j * this.W + i] = 0; }
  add(m, a, b) {
    const g = m.geometry, p = g.attributes.position, ix = g.index, e = m.matrixWorld.elements, n = (ix ? ix.count : p.count) / 3, V = new Float64Array(p.count * 3), x1 = this.W, z1 = this.H;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); V[i * 3] = (e[0] * x + e[4] * y + e[8] * z + e[12] - this.x) / this.c; V[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; V[i * 3 + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14] - this.z) / this.c; }
    for (let t = 0; t < n; t++) {
      let P = []; let lo = 1e9, hi = -1e9, l = 1e9, r = -1e9, f = 1e9, k = -1e9; for (let q = 0; q < 3; q++) { const i = (ix ? ix.getX(t * 3 + q) : t * 3 + q) * 3, x = V[i], y = V[i + 1], z = V[i + 2]; P.push([x, y, z]); lo = Math.min(lo, y); hi = Math.max(hi, y); l = Math.min(l, x); r = Math.max(r, x); f = Math.min(f, z); k = Math.max(k, z); }
      if (hi < a || lo > b || r < 0 || k < 0 || l > x1 || f > z1) continue; if (lo < a) P = cut(P, a, 1); if (hi > b) P = cut(P, b, -1); if (P.length < 2) continue;
      for (let q = 0; q < P.length; q++) { const s = P[q], u = P[(q + 1) % P.length], N = Math.min(4000, Math.ceil(Math.hypot(u[0] - s[0], u[2] - s[2]) * 2)) || 1; for (let i = 0; i <= N; i++) this.put(Math.floor(s[0] + (u[0] - s[0]) * i / N), Math.floor(s[2] + (u[2] - s[2]) * i / N)); }
      const z0 = Math.max(0, Math.ceil(Math.min(...P.map(q => q[2])) - .5)), zn = Math.min(z1 - 1, Math.floor(Math.max(...P.map(q => q[2])) - .5));
      for (let j = z0; j <= zn; j++) { let u = 1e9, v = -1e9; const y = j + .5; for (let q = 0; q < P.length; q++) { const s = P[q], w = P[(q + 1) % P.length]; if ((s[2] <= y) !== (w[2] <= y)) { const x = s[0] + (w[0] - s[0]) * (y - s[2]) / (w[2] - s[2]); u = Math.min(u, x); v = Math.max(v, x); } } for (let i = Math.max(0, Math.ceil(u - .5)); i <= Math.min(x1 - 1, Math.floor(v - .5)); i++) this.d[j * x1 + i] = 0; }
    }
  }
  // distancia a lo ocupado, en metros (dos pasadas)
  spread() {
    const { W, H, d, c } = this, S = c * Math.SQRT2; for (let i = 0; i < d.length; i++) if (d[i]) d[i] = 1e3;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; let v = d[k]; if (!v) continue; if (i) v = Math.min(v, d[k - 1] + c); if (j) { v = Math.min(v, d[k - W] + c); if (i) v = Math.min(v, d[k - W - 1] + S); if (i < W - 1) v = Math.min(v, d[k - W + 1] + S); } d[k] = v; }
    for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const k = j * W + i; let v = d[k]; if (!v) continue; if (i < W - 1) v = Math.min(v, d[k + 1] + c); if (j < H - 1) { v = Math.min(v, d[k + W] + c); if (i < W - 1) v = Math.min(v, d[k + W + 1] + S); if (i) v = Math.min(v, d[k + W - 1] + S); } d[k] = v; }
  }
  // un paso que resbala por el contorno de lo que toca, sea recto o curvo
  slide(x, z, r) { const e = this.c; for (let i = 0; i < 3; i++) { const d = this.at(x, z); if (d >= r) break; const u = this.at(x + e, z) - this.at(x - e, z), v = this.at(x, z + e) - this.at(x, z - e), l = Math.hypot(u, v); if (l < e * .4) return null; x += u / l * (r - d); z += v / l * (r - d); } return [x, z]; }
  // los rincones a los que no se llega andando cuentan como ocupados: nadie debe acabar encerrado detrás de una cama
  seal(x, z, r, ok) {
    const { W, H, d, c } = this, seen = new Uint8Array(W * H), free = k => d[k] >= r && ok(this.x + (k % W + .5) * c, this.z + ((k / W | 0) + .5) * c), s = this.near(x, z, r, ok); if (!s) return; const k0 = Math.round((s[1] - this.z) / c - .5) * W + Math.round((s[0] - this.x) / c - .5), Q = [k0]; seen[k0] = 1;
    while (Q.length) { const k = Q.pop(), i = k % W, j = k / W | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b, n = v * W + u; if (u < 0 || v < 0 || u >= W || v >= H || seen[n] || !free(n)) continue; seen[n] = 1; Q.push(n); } }
    for (let k = 0; k < d.length; k++) if (d[k] >= r && !seen[k]) d[k] = r * .5;
  }
  at(x, z) {
    const u = (x - this.x) / this.c - .5, v = (z - this.z) / this.c - .5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= this.W - 1 || j >= this.H - 1) return 0; const f = u - i, g = v - j, k = j * this.W + i, d = this.d;
    return (d[k] * (1 - f) + d[k + 1] * f) * (1 - g) + (d[k + this.W] * (1 - f) + d[k + this.W + 1] * f) * g;
  }
  // el sitio libre más cercano a un punto
  near(x, z, r, ok, max = 2.5) { if (ok(x, z) && this.at(x, z) >= r) return [x, z]; for (let q = .06; q < max; q += .06) for (let n = Math.ceil(q * 40), i = 0; i < n; i++) { const a = i / n * Math.PI * 2, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; if (ok(X, Z) && this.at(X, Z) >= r) return [X, Z]; } return null; }
}
// recorta un polígono por una altura y se queda con la parte de arriba (s = 1) o de abajo (s = -1)
function cut(P, h, s) { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], u = (a[1] - h) * s, v = (b[1] - h) * s; if (u >= 0) o.push(a); if ((u >= 0) !== (v >= 0)) { const t = u / (u - v); o.push([a[0] + (b[0] - a[0]) * t, h, a[2] + (b[2] - a[2]) * t]); } } return o; }
