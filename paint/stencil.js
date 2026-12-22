// De una imagen cualquiera a una plantilla que se podría cortar en cartón.
// 1) mira qué tipo de imagen es y separa el motivo del fondo · 2) decide qué se corta · 3) limpia el contorno
// 4) sujeta con puentes las piezas que se caerían · 5) guarda la distancia al borde, para que el corte salga nítido a cualquier tamaño.
// Sin DOM: corre igual en un hilo aparte.

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ── Utilidades de imagen ──────────────────────────────────────────────────
function blur(src, w, h, s) {   // gaussiana aproximada con tres cajas
  if (s < .3) return src.slice(); let a = src.slice(), b = new Float32Array(a.length); const r = Math.max(1, Math.round(s * .95));
  for (let k = 0; k < 3; k++) {
    for (let y = 0; y < h; y++) { const o = y * w; let t = 0; for (let i = -r; i <= r; i++) t += a[o + clamp(i, 0, w - 1)]; for (let x = 0; x < w; x++) { b[o + x] = t / (2 * r + 1); t += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let t = 0; for (let i = -r; i <= r; i++) t += b[clamp(i, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = t / (2 * r + 1); t += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
  } return a;
}
function otsu(v, mask, k = 1) {   // k umbrales; devuelve también lo separados que quedan los tonos
  const H = new Float64Array(128); let n = 0; for (let i = 0; i < v.length; i++) if (!mask || mask[i]) { H[clamp(v[i] * 1.27 | 0, 0, 127)]++; n++; } if (!n) return { t: Array(k).fill(50), eta: 0 };
  const P = new Float64Array(129), S = new Float64Array(129); for (let i = 0; i < 128; i++) { P[i + 1] = P[i] + H[i] / n; S[i + 1] = S[i] + i * H[i] / n; } const mu = S[128]; let va = 0; for (let i = 0; i < 128; i++) va += (i - mu) ** 2 * H[i] / n;
  const g = (a, b) => { const p = P[b] - P[a]; return p > 1e-6 ? (S[b] - S[a]) ** 2 / p : 0; }; let best = -1, t = [];
  if (k === 1) for (let a = 1; a < 128; a++) { const q = g(0, a) + g(a, 128); if (q > best) { best = q; t = [a]; } }
  if (k === 2) for (let a = 1; a < 126; a++) for (let b = a + 2; b < 128; b++) { const q = g(0, a) + g(a, b) + g(b, 128); if (q > best) { best = q; t = [a, b]; } }
  if (k === 3) for (let a = 2; a < 122; a += 2) for (let b = a + 2; b < 125; b += 2) for (let c = b + 2; c < 128; c += 2) { const q = g(0, a) + g(a, b) + g(b, c) + g(c, 128); if (q > best) { best = q; t = [a, b, c]; } }
  return { t: t.map(x => x / 1.27), eta: va > 1e-3 ? (best - mu * mu) / va : 0 };
}
// componentes conexos de los píxeles con m[i]===v
function label(m, w, h, v) {
  const L = new Int32Array(w * h).fill(-1), Q = new Int32Array(w * h), out = []; for (let s = 0; s < m.length; s++) { if (m[s] !== v || L[s] >= 0) continue; let a = 0, b = 0, n = 0, sx = 0, sy = 0, edge = false; Q[b++] = s; L[s] = out.length;
    while (a < b) { const i = Q[a++], x = i % w, y = i / w | 0; n++; sx += x; sy += y; if (!x || !y || x === w - 1 || y === h - 1) edge = true; if (x && m[i - 1] === v && L[i - 1] < 0) { L[i - 1] = L[s]; Q[b++] = i - 1; } if (x < w - 1 && m[i + 1] === v && L[i + 1] < 0) { L[i + 1] = L[s]; Q[b++] = i + 1; } if (y && m[i - w] === v && L[i - w] < 0) { L[i - w] = L[s]; Q[b++] = i - w; } if (y < h - 1 && m[i + w] === v && L[i + w] < 0) { L[i + w] = L[s]; Q[b++] = i + w; } }
    out.push({ n, x: sx / n, y: sy / n, edge }); } return { L, c: out };
}
// distancia exacta al píxel más cercano con m===v, y cuál es
function near(m, w, h, v) {
  const N = w * h, D = new Float32Array(N), F = new Int32Array(N), M = Math.max(w, h), f = new Float64Array(M), d = new Float64Array(M), z = new Float64Array(M + 1), p = new Int32Array(M), INF = 1e12, G = new Int32Array(N), T = new Float32Array(N);
  const pass = n => { let k = 0; p[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < n; q++) { let s; do { const r = p[k]; s = ((f[q] + q * q) - (f[r] + r * r)) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; p[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - p[k]) ** 2 + f[p[k]]; f2[q] = p[k]; } }, f2 = new Int32Array(M);
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = m[y * w + x] === v ? 0 : 1e9; pass(h); for (let y = 0; y < h; y++) { T[y * w + x] = d[y]; G[y * w + x] = f2[y] * w + x; } }
  for (let y = 0; y < h; y++) { const o = y * w; for (let x = 0; x < w; x++) f[x] = T[o + x]; pass(w); for (let x = 0; x < w; x++) { D[o + x] = Math.sqrt(d[x]); F[o + x] = G[o + f2[x]]; } } return { D, F };
}

// ── 1 · Qué hay en la imagen ──────────────────────────────────────────────
export function look({ data, w, h }) {
  const N = w * h, L = new Float32Array(N), A = new Float32Array(N), B = new Float32Array(N), al = new Uint8Array(N); let clear = 0; const lin = new Float32Array(256); for (let i = 0; i < 256; i++) lin[i] = i <= 10 ? i / 3294.6 : ((i / 255 + .055) / 1.055) ** 2.4; const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + .13793;
  for (let i = 0; i < N; i++) { const a = data[i * 4 + 3]; al[i] = a > 127 ? 1 : 0; if (!al[i]) clear++; const k = a / 255, q = c => lin[data[i * 4 + c]] * k + (1 - k), r = q(0), g = q(1), b = q(2), x = f((r * .4124 + g * .3576 + b * .1805) / .9505), y = f(r * .2126 + g * .7152 + b * .0722), z = f((r * .0193 + g * .1192 + b * .9505) / 1.089); L[i] = 116 * y - 16; A[i] = 500 * (x - y); B[i] = 200 * (y - z); }
  const med = a => { const s = Float32Array.from(a).sort(); return s[s.length >> 1]; }, bi = [], q = Math.max(1, Math.round(Math.min(w, h) * .02)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < q || y < q || x >= w - q || y >= h - q) bi.push(y * w + x);
  const bg = [L, A, B].map(c => med(bi.map(i => c[i]))), dE = new Float32Array(N); for (let i = 0; i < N; i++) dE[i] = Math.hypot(L[i] - bg[0], A[i] - bg[1], B[i] - bg[2]); const flat = bi.filter(i => dE[i] < 11).length / bi.length;
  const hue = new Map(); for (let i = 0; i < N; i += 3) if (al[i]) { const k = (L[i] / 9 | 0) + ',' + Math.round(A[i] / 14) + ',' + Math.round(B[i] / 14); hue.set(k, (hue.get(k) || 0) + 1); } const top = [...hue.values()].sort((a, b) => b - a), tot = top.reduce((a, b) => a + b, 0); let acc = 0, colors = 0; for (const n of top) { acc += n; colors++; if (acc > tot * .93) break; }
  let kind = clear > N * .02 ? 'png' : flat > .8 ? 'liso' : 'foto', S = new Uint8Array(N), found = true;
  if (kind === 'png') S.set(al);
  else if (kind === 'liso') { const t = clamp(otsu(dE).t[0], 9, 34); for (let i = 0; i < N; i++) S[i] = dE[i] > t ? 1 : 0; }
  else { S = subject(L, A, B, w, h, bi); const n = S.reduce((a, b) => a + b, 0) / N; if (n < .05 || n > .9) { S.fill(1); found = false; } }
  return { w, h, L, S, kind, colors, found, dark: bg[0] < 45 };
}
// en una foto: los colores que abundan en el borde y no en el centro son fondo
function subject(L, A, B, w, h, bi) {
  const N = w * h, K = 8, C = []; let seed = 9; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; for (let k = 0; k < K; k++) { let b = 0, bd = -1; for (let t = 0; t < 40; t++) { const i = rnd() * N | 0, d = C.length ? Math.min(...C.map(c => (L[i] - c[0]) ** 2 + (A[i] - c[1]) ** 2 + (B[i] - c[2]) ** 2)) : 1; if (d > bd) { bd = d; b = i; } } C.push([L[b], A[b], B[b]]); } const id = new Uint8Array(N);
  for (let it = 0; it < 9; it++) { const s = C.map(() => [0, 0, 0, 0]), st = it < 8 ? 3 : 1; for (let i = 0; i < N; i += st) { let m = 1e9, k = 0; for (let j = 0; j < K; j++) { const c = C[j], d = (L[i] - c[0]) ** 2 * .7 + (A[i] - c[1]) ** 2 * 1.6 + (B[i] - c[2]) ** 2 * 1.6; if (d < m) { m = d; k = j; } } id[i] = k; const q = s[k]; q[0] += L[i]; q[1] += A[i]; q[2] += B[i]; q[3]++; } if (it < 8) s.forEach((q, j) => { if (q[3]) C[j] = [q[0] / q[3], q[1] / q[3], q[2] / q[3]]; }); }
  const e = new Float64Array(K), c = new Float64Array(K); for (const i of bi) e[id[i]] += 1 / bi.length; let cn = 0; for (let y = h * .2 | 0; y < h * .85; y++) for (let x = w * .28 | 0; x < w * .72; x++) { c[id[y * w + x]]++; cn++; }
  const sc = new Float32Array(N), p = Array.from({ length: K }, (_, k) => (c[k] / cn + .01) / (c[k] / cn + e[k] + .02) - (e[k] > .04 && c[k] / cn < e[k] * 1.9 ? .22 : 0)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, u = (x / w - .5) * 2, v = (y / h - .52) * 2; sc[i] = p[id[i]] + .13 * (.5 - Math.hypot(u, v * .9)); }
  const b = blur(sc, w, h, Math.max(w, h) * .007), m = new Uint8Array(N); for (let i = 0; i < N; i++) m[i] = b[i] > .5 ? 1 : 0; const q = label(m, w, h, 1), big = Math.max(...q.c.map(x => x.n), 1); for (let i = 0; i < N; i++) if (m[i] && q.c[q.L[i]].n < big * .12) m[i] = 0; const z = label(m, w, h, 0); for (let i = 0; i < N; i++) if (!m[i] && !z.c[z.L[i]].edge) m[i] = 1; return m;
}

// ── 2 · Qué se corta ──────────────────────────────────────────────────────
// o: mode auto|silueta|tonos|contorno · detail 0–1 · level −1…1 · layers 1–3 · bridge 0–1 (0 = sin puentes) · invert · bg (incluir el fondo)
export const DEF = { mode: 'auto', detail: .55, level: 0, layers: 1, bridge: .4, invert: false, bg: false, margin: .1 };
export function decide(I) {   // elección automática y su explicación
  const n = I.S.reduce((a, b) => a + b, 0) || 1, e = otsu(I.L, I.S), t = e.t[0]; const D = new Uint8Array(I.L.length); let d = 0; for (let i = 0; i < D.length; i++) if (I.S[i] && I.L[i] < t) { D[i] = 1; d++; } const main = Math.max(0, ...label(D, I.w, I.h, 1).c.map(c => c.n)) / (d || 1), two = e.eta > .62 && d / n > (main > .5 ? .05 : .2) && d / n < .94, photo = I.kind === 'foto' || (I.colors > 26 && !(I.kind === 'liso' && n / I.L.length < .3));
  if (I.kind === 'foto') return { mode: 'tonos', layers: 2, detail: .5, bg: !I.found, say: I.found ? 'Foto: he separado el motivo del fondo y lo he dividido en dos tonos' : 'Foto sin un motivo claro: he recortado las sombras de toda la imagen' };
  if (photo && two) return { mode: 'tonos', layers: 2, detail: .55, say: 'Ilustración con volumen: dos capas, de clara a oscura' };
  if (two && I.kind === 'png') return { mode: 'tonos', layers: 1, detail: .65, say: 'Dibujo con línea oscura: se corta la línea y las sombras' };
  if (two && n / I.L.length > .22) return { mode: 'tonos', layers: 1, detail: .65, say: 'Dibujo sobre fondo liso: fondo fuera y se cortan las zonas oscuras' };
  return { mode: 'silueta', layers: 1, detail: .7, say: I.kind === 'png' ? 'Imagen con transparencia: se corta la silueta' : 'Logo o texto sobre fondo liso: se corta la forma' };
}
function fields(I, o) {   // un campo por capa: >0,5 se corta
  const { w, h, L, S } = I, N = w * h, M = Math.max(w, h), sg = M * (.0088 - .0076 * o.detail), sub = o.bg && o.mode !== 'silueta' ? null : S, out = [], to = b => blur(b, w, h, sg);
  if (o.mode === 'silueta') { const b = new Float32Array(N); for (let i = 0; i < N; i++) b[i] = S[i] ? !o.invert : o.invert; if (o.level) { const q = blur(b, w, h, M * .012), t = .5 - o.level * .42, r = new Float32Array(N); for (let i = 0; i < N; i++) r[i] = q[i] > t; return [to(r)]; } return [to(b)]; }
  const wide = blur(L, w, h, M * .06), X = new Float32Array(N); for (let i = 0; i < N; i++) X[i] = clamp(L[i] + (L[i] - wide[i]) * .38, 0, 100);
  if (o.mode === 'contorno') {   // trazo de tinta: diferencia de gaussianas
    const s = M * (.0052 - .0036 * o.detail), a = blur(X, w, h, s), b = blur(X, w, h, s * 1.9), q = new Float32Array(N), e = S && blur(Float32Array.from(S), w, h, s), th = 2.1 - o.level * 1.9 - o.detail * .7; for (let i = 0; i < N; i++) { const l = b[i] - a[i] > th || (sub && I.kind !== 'foto' && e[i] > .12 && e[i] < .5); q[i] = (l && (!sub || e[i] > .1)) !== o.invert ? 1 : 0; if (o.invert && sub && e[i] < .5) q[i] = 0; } return [blur(q, w, h, sg * .55)];
  }
  const base = o.layers > 1 && sub, T = otsu(X, sub, o.layers - (base ? 1 : 0)).t, Y = blur(X, w, h, sg * .7); for (const t0 of T.reverse()) { const t = clamp(t0 + o.level * 26, 2, 98), b = new Float32Array(N); for (let i = 0; i < N; i++) b[i] = (!sub || S[i]) && (Y[i] < t) !== o.invert ? 1 : 0; out.push(to(b)); } if (base) out.unshift(to(Float32Array.from(S))); return out;   // la primera capa es la silueta entera, como en un stencil de varias capas
}

// ── 3–5 · Limpiar, sujetar y medir ────────────────────────────────────────
export function build(I, opt = {}, size = 1024) {
  const o = { ...DEF, ...opt }; let say = ''; if (o.mode === 'auto') { const d = decide(I); say = d.say; Object.assign(o, d, opt.layers ? { layers: opt.layers } : {}); } const F = fields(I, o); const { w, h } = I;
  // recorte común a todas las capas
  let x0 = w, y0 = h, x1 = 0, y1 = 0; for (const f of F) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (f[y * w + x] > .5) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (x1 < x0) return { empty: true, say };
  x1++; y1++; const m = Math.max(x1 - x0, y1 - y0) * o.margin + 2, cw = x1 - x0 + 2 * m, ch = y1 - y0 + 2 * m, k = size / Math.max(cw, ch), W = Math.max(16, Math.round(cw * k)), H = Math.max(16, Math.round(ch * k)), layers = []; let bridges = 0, loose = 0;
  for (const f of F) {
    const c = new Uint8Array(W * H), at = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 0 : f[y * w + x]; let cut = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = (x + .5) / k - m + x0 - .5, v = (y + .5) / k - m + y0 - .5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; c[y * W + x] = q > .5 ? 1 : 0; }
    // motas: fuera las que no se podrían cortar a mano
    const amin = Math.max(6, W * H * (.00055 - .0005 * o.detail)); for (const v of [1, 0]) { const q = label(c, W, H, v); for (let i = 0; i < c.length; i++) if (c[i] === v && q.c[q.L[i]].n < amin * (v ? 1 : .8)) c[i] = 1 - v; }
    if (o.bridge > 0) { const b = tie(c, W, H, Math.max(1.6, size * (.0035 + .017 * o.bridge)), W * H); bridges += b.n; loose += b.loose; } for (let i = 0; i < c.length; i++) cut += c[i];
    const a = near(c, W, H, 0).D, b = near(c, W, H, 1).D, s = new Uint8Array(W * H), SP = size / 32; for (let i = 0; i < s.length; i++) s[i] = Math.round(128 + clamp((c[i] ? a[i] - .5 : .5 - b[i]) / SP, -1, 1) * 127); layers.push({ sdf: s, cut: cut / c.length });
  }
  const L = layers.filter(l => l.cut > .0004); return L.length ? { w: W, h: H, layers: L, bridges, loose, say, mode: o.mode, params: o } : { empty: true, say };
}
// une cada isla de cartón con lo más cercano, por el camino más corto; las grandes llevan dos puentes
function tie(c, w, h, bw, tot) {
  const g = label(c, w, h, 0), n = g.c.length; if (n < 2) return { n: 0, loose: 0 }; const { D, F } = near(c, w, h, 0), E = new Map(), L = g.L, add = (p, q) => { const a = L[F[p]], b = L[F[q]]; if (a === b) return; const len = D[p] + D[q]; for (const [s, e, t, f] of [[a, F[p], b, F[q]], [b, F[q], a, F[p]]]) { if (g.c[s].edge) continue; const an = Math.atan2(e / w - g.c[s].y, e % w - g.c[s].x), k = s * 12 + Math.min(11, (an + Math.PI) / 6.2832 * 12 | 0), o = E.get(k); if (!o || len < o.len) E.set(k, { len, s, t, e, f, an }); } };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!c[i]) continue; if (x < w - 1 && c[i + 1]) add(i, i + 1); if (y < h - 1 && c[i + w]) add(i, i + w); }
  const par = Int32Array.from({ length: n }, (_, i) => i), find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }; let root = -1; g.c.forEach((q, i) => { if (q.edge) { if (root < 0) root = i; par[find(i)] = find(root); } });
  const all = [...E.values()].sort((a, b) => a.len - b.len), first = new Map(); let k = 0; const carve = e => { const ax = e.e % w, ay = e.e / w | 0, bx = e.f % w, by = e.f / w | 0, dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, ex = 2, r = bw / 2; for (let y = Math.max(0, Math.floor(Math.min(ay, by) - r - 2)); y <= Math.min(h - 1, Math.max(ay, by) + r + 2); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - r - 2)); x <= Math.min(w - 1, Math.max(ax, bx) + r + 2); x++) { const t = ((x - ax) * dx + (y - ay) * dy) / l, u = Math.abs((x - ax) * dy - (y - ay) * dx) / l; if (t > -ex && t < l + ex && u <= r) c[y * w + x] = 0; } k++; };
  for (const e of all) { const a = find(e.s), b = find(e.t); if (a === b) continue; par[a] = b; carve(e); for (const s of [e.s, e.t]) if (!first.has(s)) first.set(s, e.s === s ? e.an : Math.atan2((e.f / w | 0) - g.c[s].y, e.f % w - g.c[s].x)); }
  g.c.forEach((q, i) => { if (q.edge || q.n < tot * .004) return; const a0 = first.get(i); if (a0 == null) return; const l = all.filter(e => e.s === i && Math.cos(e.an - a0) < -.25); if (l.length && l[0].len < Math.sqrt(tot) * .16) carve(l[0]); }); return { n: k, loose: g.c.filter(q => !q.edge).length };
}
