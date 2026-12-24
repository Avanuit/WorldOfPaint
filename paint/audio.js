// Todo el sonido se sintetiza, pero con medidas de verdad: cada roce tiene el espectro de una grabación real de esa
// herramienta y la canica suena con los modos, las caídas y el ritmo irregular de una lata agitada.
const TER = [63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000];
// decibelios por tercio de octava
const TEX = {
  fieltro: [-30, -26, -22, -18, -18, -20, -20, -20, -20, -15, -8, -1, -2, -6, -6, -8, -6, -12, -11, -8, -9, -11, -12, -15, -22],
  ancho: [-28, -24, -20, -17, -15, -14, -13, -11, -8, -5, -2, 0, -2, -5, -7, -9, -9, -13, -14, -13, -14, -16, -18, -22, -28],
  mojado: [-26, -22, -18, -15, -13, -11, -9, -7, -4, -2, 0, -1, -4, -7, -9, -11, -13, -16, -17, -17, -19, -22, -25, -30, -36],
  bola: [-30, -28, -26, -24, -22, -20, -18, -17, -16, -15, -14, -13, -11, -9, -7, -5, -2, 0, 0, -1, -3, -6, -9, -13, -20],
  cera: [-24, -18, -14, -11, -8, -5, -2, 0, -1, -2, -4, -6, -7, -8, -9, -10, -11, -12, -12, -13, -14, -16, -19, -24, -30],
  tiza: [-9, -6, -4, -3, -1, 0, 0, -2, -3, -4, -8, -9, -10, -11, -12, -13, -12, -10, -8, -6, -4, -2, -5, -9, -16],
  acero: [-14, -10, -9, -8, -7, -5, -4, -2, 0, -2, -4, -4, -8, -10, -10, -9, -7, -6, -5, -5, -6, -8, -11, -15, -21],
  cerdas: [-25, -23, -21, -19, -17, -15, -13, -15, -16, -16, -14, -13, -11, -8, -5, -4, -3, -3, -4, -4, -2, 0, -3, -6, -12],
  lana: [-24, -20, -17, -15, -14, -13, -11, -13, -15, -16, -17, -14, -11, -7, -5, -4, -2, -1, 0, 0, 0, -6, -13, -20, -28],
  trapo: [-20, -15, -11, -8, -5, -3, -1, 0, 0, -1, -2, -3, -5, -7, -9, -11, -12, -13, -14, -16, -18, -21, -24, -29, -36],
  chorro: [-34, -32, -30, -28, -26, -25, -24, -22, -20, -17, -16, -15, -15, -14, -13, -12, -11, -10, -9, -8, -6, -1, 0, -1, -4],
  rugido: [-12, -9, -7, -5, -4, -3, -2, -1, 0, 0, 0, -1, -1, -2, -2, -3, -3, -3, -3, -4, -5, -6, -8, -11, -16]
};
// t: textura · g: nivel · a: cuánto se nota el grano del muro · r: tono · sq: chillidos por metro · tap: cómo toca
const KIT = {
  bala: { t: 'fieltro', g: .30, a: .5, r: 1.14, sq: 1.3, tap: 'fieltro' }, bisel: { t: 'fieltro', g: .36, a: .5, r: 1, sq: 1.2, tap: 'fieltro' }, ancho: { t: 'ancho', g: .42, a: .45, r: 1, sq: .9, tap: 'fieltro' }, jumbo: { t: 'ancho', g: .50, a: .5, r: .84, sq: .6, tap: 'fieltro' },
  mop: { t: 'mojado', g: .34, a: .22, r: 1, wet: 1, tap: 'mojado' }, mopx: { t: 'mojado', g: .40, a: .22, r: .84, wet: 1.3, tap: 'mojado' }, squeezer: { t: 'mojado', g: .36, a: .25, r: .94, wet: 1.6, tap: 'mojado' }, dripstick: { t: 'bola', g: .24, a: .7, r: 1, wet: .35, tap: 'bola' },
  barra: { t: 'cera', g: .32, a: .8, r: 1, tap: 'cera' }, tiza: { t: 'tiza', g: .24, a: .85, r: 1, tap: 'tiza' }, rayador: { t: 'acero', g: .38, a: .9, r: 1.05, tap: 'acero' },
  brocha: { t: 'cerdas', g: .40, a: .3, r: 1, tap: 'cerdas' }, rodillo: { t: 'lana', g: .46, a: .35, r: 1, eje: 1, tap: 'rodillo' }, trapo: { t: 'trapo', g: .30, a: .2, r: 1, tap: 'cerdas' }
};
// qué pone el muro: a: grano · pk: resonancia de la chapa o la tabla (Hz, dB) · hi: brillo · sq: cuánto chilla el fieltro
const MAT = { muro: { a: 1, pk: [300, 0], hi: 0, sq: .05 }, metal: { a: .14, pk: [330, 8], hi: 2, sq: .5, ring: [[310, .5, .055], [525, .32, .04], [870, .2, .026]] }, vidrio: { a: .03, pk: [900, 3], hi: 1, sq: 1, ring: [[1240, .22, .045], [2900, .16, .028]] }, azulejo: { a: .14, pk: [700, 2], hi: 2, sq: .45, ring: [[980, .2, .012]] }, madera: { a: .55, pk: [240, 6], hi: -2, sq: .06, ring: [[230, .6, .02], [510, .3, .014]] }, tela: { a: .3, pk: [300, 0], hi: -9, sq: 0 } };
// golpes: [Hz, fuerza, segundos que tarda en apagarse]; n: ruido [nivel, segundos, Hz]
const TAP = {
  fieltro: { m: [[185, 1, .010], [410, .4, .006]], n: [.35, .004, 1500], g: .15 }, mojado: { m: [[140, 1, .016], [320, .5, .011]], n: [.6, .012, 900], g: .20 }, bola: { m: [[210, .5, .010], [2300, .35, .004], [4100, .7, .004], [6200, .45, .003]], n: [.3, .001, 5000], g: .13 }, cera: { m: [[240, 1, .009], [620, .4, .005]], n: [.3, .004, 1800], g: .16 },
  tiza: { m: [[430, .5, .006], [1250, .5, .004], [3400, .6, .003], [6800, .45, .002]], n: [.6, .003, 5000], g: .20 }, acero: { m: [[1900, .4, .007], [3600, .7, .009], [5200, .5, .007], [8100, .3, .005]], n: [.4, .001, 6000], g: .14 }, cerdas: { m: [[170, .5, .012]], n: [1, .020, 2600], g: .10 }, rodillo: { m: [[205, 1, .020], [280, .7, .018], [730, .4, .010], [1023, .3, .010], [2400, .12, .008]], n: [.5, .020, 1600], g: .24 },
  dedo: { m: [[1750, .6, .0024], [3300, .5, .0018], [5200, .25, .0012]], n: [.35, .0008, 4000], g: .15 }, plas: { m: [[1450, .8, .0045], [2300, .7, .004], [3900, .5, .003], [6100, .3, .002]], n: [.6, .001, 5000], g: .22 }, palo: { m: [[420, 1, .010], [960, .6, .007], [2100, .3, .004]], n: [.3, .002, 2500], g: .20 }, aro: { m: [[2140, .5, .05], [3480, .7, .06], [5230, .6, .045], [7900, .3, .03]], n: [.4, .001, 7000], g: .10 }, bote: { m: [[96, 1, .040], [182, .5, .022], [430, .2, .010]], n: [.25, .005, 1100], g: .5 }
};
// modos de una lata de aluminio con pintura dentro, leídos de tres grabaciones
const LATA = [[1034, .30], [1227, .42], [1540, .28], [1680, .5], [1860, .34], [1992, .8], [2132, .72], [2239, .55], [2519, .42], [2745, .34], [3488, .42], [3725, .6], [4070, .95], [4167, 1], [4450, .62], [4780, .6], [5340, .6], [7117, .5], [7280, .62], [9670, .36], [9880, .46]];
const EJE = [904, 1590, 2100, 2440, 2681, 4600];
const LUGAR = { metro: [1.7, .20, .012], casa: [.50, .13, .004], mural: [.16, .06, .009], valla: [.10, .025, .006] };   // eco de cada sitio: segundos, cuánto y retraso
const R = Math.random, hz = (a, b) => a + R() * (b - a);
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } } for (let l = 2; l <= n; l <<= 1) { const h = l / 2, C = new Float32Array(h), S = new Float32Array(h); for (let k = 0; k < h; k++) { C[k] = Math.cos(6.283185307 * k / l); S[k] = Math.sin(6.283185307 * k / l); } for (let i = 0; i < n; i += l) for (let k = 0; k < h; k++) { const p = i + k, q = p + h, r = re[q] * C[k] - im[q] * S[k], m = re[q] * S[k] + im[q] * C[k]; re[q] = re[p] - r; im[q] = im[p] - m; re[p] += r; im[p] += m; } } }

export class Sound {
  constructor() { this.muted = false; this.vol = { all: .8, fx: .8, amb: .4 }; this.bank = new Map(); this.kind = null; }
  start(ctx) {
    if (this.c) { this.c.resume?.(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C && !ctx) return; const c = this.c = ctx || new C(); this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination); for (const k of ['fx', 'amb']) { this[k] = c.createGain(); this[k].connect(this.out); } this.volume();
    this.hub = c.createGain(); this.hub.connect(this.fx); this.ec = c.createGain(); this.ec.gain.value = 0; this.hub.connect(this.ec);
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
    if (this.want) this.ambient(this.want);
  }
  // ── Materia prima ─────────────────────────────────────────────────────────
  keep(k, fn) { let b = this.bank.get(k); if (!b) this.bank.set(k, b = fn()); return b; }
  buf(n, fn) { const b = this.c.createBuffer(1, n, this.c.sampleRate); fn(b.getChannelData(0), this.c.sampleRate); return b; }
  // ruido con el espectro pedido. Sale de una transformada inversa: el final empalma con el principio
  tex(k) {
    return this.keep('t' + k, () => this.buf(65536, (d, sr) => { const N = d.length, re = new Float32Array(N), im = new Float32Array(N), D = TEX[k]; let e = 0; for (let i = 1; i < N / 2; i++) { const f = i * sr / N; if (f < 45 || f > 19000) continue; const x = Math.max(0, Math.min(23.999, Math.log2(f / 63) * 3)), j = x | 0, db = D[j] + (D[j + 1] - D[j]) * (x - j) - (f < 63 ? 12 * Math.log2(63 / f) * 2 : 0), a = Math.pow(10, db / 20) / Math.sqrt(f), p = R() * 6.2832; re[i] = a * Math.cos(p); im[i] = a * Math.sin(p); } fft(re, im); for (let i = 0; i < N; i++) e += re[i] * re[i]; e = .2 / Math.sqrt(e / N); for (let i = 0; i < N; i++) d[i] = Math.max(-1, Math.min(1, re[i] * e)); }));
  }
  // grano del muro: topes sueltos, cada uno con su fuerza. Se lee más deprisa cuanto más corre la mano. Media 0
  grain() { return this.keep('grano', () => this.buf(131072, (d, sr) => { const N = d.length, n = N / sr * 130 | 0; for (let i = 0; i < n; i++) { const o = R() * N | 0, a = -Math.log(1 - R() * .985), T = sr * hz(.0012, .005), L = T * 5 | 0; for (let j = 0; j < L; j++) d[(o + j) % N] += a * Math.exp(-j / T) * Math.min(1, j / (sr * .0003)); } let m = 0; for (const v of d) m += v; m /= N; for (let i = 0; i < N; i++) d[i] = Math.min(6, d[i] / m) - 1; })); }
  // varias tomas de cada golpe, para que no se repita nunca igual
  tap(k, mat) {
    return this.keep(k + (mat || ''), () => { const T = TAP[k], ms = [...T.m, ...(MAT[mat]?.ring || [])], L = Math.max(...ms.map(m => m[2])) * 7 + .012; return Array.from({ length: 4 }, () => this.buf(this.c.sampleRate * L | 0, (d, sr) => { this.modes(d, sr, 0, ms.map(([f, a, t]) => [f * hz(.96, 1.04), a * hz(.55, 1.1), t * hz(.8, 1.2)]), 1); const [a, t, f] = T.n, w = Math.exp(-6.2832 * f / sr); let y = 0, z = 0; for (let i = 0; i < d.length && i < sr * t * 6; i++) { const x = R() * 2 - 1; y = x + (y - x) * w; z += (y - z) * .9; d[i] += z * a * 1.6 * Math.exp(-i / sr / t); } this.norm(d); })); });
  }
  modes(d, sr, o, ms, g) { for (const [f, a, t] of ms) { const w = 6.2832 * f / sr, p = R() * 6.28, k = Math.exp(-1 / sr / t), L = Math.min(d.length - o, sr * t * 7 | 0); let e = a * g; for (let i = 0; i < L; i++) { d[o + i] += e * Math.sin(p + w * i) * (i < 6 ? i / 6 : 1); e *= k; } } }
  norm(d) { let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); m = 1 / (m || 1); for (let i = 0; i < d.length; i++) d[i] *= m; return d; }
  play(b, t, g, rate = 1, pan = 0) { const c = this.c, s = c.createBufferSource(), a = c.createGain(); if (Array.isArray(b)) b = b[R() * b.length | 0]; s.buffer = b; s.playbackRate.value = rate; a.gain.value = g; let n = s.connect(a); if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; n = n.connect(p); } n.connect(this.hub); s.start(Math.max(0, t)); return s; }
  hit(k, g = 1, dly = 0, mat, rate = 1) { if (this.c) this.play(this.tap(k, mat), this.c.currentTime + dly, TAP[k].g * g, rate * hz(.96, 1.04)); }
  loop(rate = 1) { const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random()); return s; }
  // ── Pintar ────────────────────────────────────────────────────────────────
  // se llama en cada cuadro: k: herramienta (null: lata) · d, w: distancia y ancho del chorro · v: metros por segundo · p: presión · mat: qué hay debajo
  work(on, o) {
    if (!this.c) return; const t = this.c.currentTime, k = o.erase ? 'trapo' : o.k || 'lata'; if (this.run && (!on || this.kind !== k)) this.lift(t); if (!on) return; if (!this.run) { this.kind = k; this.run = k === 'lata' || k === 'extintor' ? this.jet(k, t) : this.rub(k, o, t); this.v = 0; } const r = this.run, v = this.v += (Math.min(3.2, o.v || 0) - this.v) * .45, to = (p, x, s = .03) => p.setTargetAtTime(x, t, s);
    if (k === 'lata') { const w = Math.min(1, o.w * 9), near = Math.min(1, .05 / Math.max(.015, o.d)); to(r.g.gain, .42 + .5 * w); to(r.s.playbackRate, 1.06 - .30 * w + .03 * v, .05); to(r.sh.gain, 2 - 9 * w); to(r.pk.gain, 3 + 7 * w + 4 * near); to(r.pk.frequency, 1500 - 800 * w); return; }
    if (k === 'extintor') { to(r.g.gain, .66 + .1 * Math.sin(t * 23) * R(), .05); to(r.pk.frequency, 210 + 60 * R(), .08); return; }
    const K = r.K, M = MAT[o.mat] || MAT.muro, P = .8 + .45 * (o.p || 0), a = K.a * M.a; if (r.M !== M) { r.M = M; to(r.pk.gain, M.pk[1]); to(r.pk.frequency, M.pk[0]); }
    to(r.g.gain, K.g * P * (v < .012 ? 0 : Math.pow(Math.min(1.7, v / .7), .72)) * (.75 + .25 * M.a), .022); to(r.am.gain, a * .85); to(r.gs.playbackRate, Math.max(.18, Math.min(3, v / .8)), .02); to(r.s.playbackRate, K.r * (.86 + .15 * Math.min(2, v)) * (1.04 - .12 * (o.p || 0)), .03); to(r.sh.gain, M.hi - 5 + 5 * Math.min(1.7, v)); r.trip += v * (o.dt || .016);
    // chillidos del fieltro en lo liso, el eje del rodillo y el borboteo de la tinta: van por metros recorridos, no por reloj
    if (r.trip > r.next) { const T = r.trip; if (K.eje) { r.next = T + hz(.035, .085); if (R() < .62) this.play(this.keep('eje', () => { const f = EJE.map(q => q * hz(.94, 1.06)); return Array.from({ length: 5 }, () => this.buf(this.c.sampleRate * .07 | 0, (d, sr) => { this.modes(d, sr, 0, f.map(q => [q * hz(.99, 1.01), R() ** 2 + .05, hz(.004, .010)]), 1); if (R() < .5) this.modes(d, sr, sr * hz(.012, .03) | 0, f.map(q => [q * 1.02, R() ** 2, .005]), .5); this.norm(d); })); }), t, hz(.012, .05) * Math.min(1.3, .5 + v)); } else if (K.wet) { r.next = T + hz(.03, .11) / K.wet; this.glup(t, hz(.012, .035) * K.wet * P); } else { r.next = T + Math.min(4, -Math.log(1 - R() * .98) / ((K.sq || 0) * M.sq + .001)); if (T > .02 && v > .1 && v < 1.9) this.squeak(t, hz(.010, .024) * (K.g / .36)); } }
  }
  // roce: textura de la herramienta × grano del muro → resonancia de lo que hay debajo → brillo según la velocidad
  rub(k, o, t) {
    const c = this.c, K = KIT[k] || KIT.bisel, M = MAT[o.mat] || MAT.muro, s = c.createBufferSource(), gs = c.createBufferSource(), am = c.createGain(), mul = c.createGain(), pk = c.createBiquadFilter(), sh = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.tex(K.t); gs.buffer = this.grain(); s.loop = gs.loop = true; am.gain.value = K.a * M.a * .85; pk.type = 'peaking'; pk.Q.value = 1.1; pk.frequency.value = M.pk[0]; pk.gain.value = M.pk[1]; sh.type = 'highshelf'; sh.frequency.value = 3200; sh.gain.value = M.hi - 4; g.gain.value = 0;
    gs.connect(am).connect(mul.gain); s.connect(mul).connect(pk).connect(sh).connect(g).connect(this.hub); s.start(t, R()); gs.start(t, R() * 2); this.play(this.tap(K.tap, o.mat), t, TAP[K.tap].g * (.75 + .5 * (o.p || 0)), hz(.95, 1.05)); if (K.wet) this.glup(t + .01, .05 * K.wet); return { K, M, s, gs, am, pk, sh, g, trip: 0, next: K.eje ? .03 : K.wet ? .05 : hz(.03, .5), src: [s, gs] };
  }
  // chorro: válvula, golpe de presión y siseo. El extintor es lo mismo, con tripas
  jet(k, t) {
    const c = this.c, X = k === 'extintor', s = c.createBufferSource(), pk = c.createBiquadFilter(), sh = c.createBiquadFilter(), g = c.createGain(), b = c.createGain(); s.buffer = this.tex(X ? 'rugido' : 'chorro'); s.loop = true; pk.type = 'peaking'; pk.Q.value = X ? .8 : .6; pk.frequency.value = X ? 220 : 1300; pk.gain.value = X ? 3 : 4; sh.type = 'highshelf'; sh.frequency.value = X ? 2500 : 5200; sh.gain.value = 0; g.gain.value = 0; b.gain.setValueAtTime(0, t); b.gain.linearRampToValueAtTime(X ? 1.7 : 1.35, t + (X ? .05 : .009)); b.gain.setTargetAtTime(1, t + (X ? .06 : .012), X ? .16 : .03); g.gain.value = X ? .62 : .5; s.connect(pk).connect(sh).connect(g).connect(b).connect(this.hub); s.start(t, R());
    this.play(this.tap(X ? 'rodillo' : 'dedo'), t, X ? .3 : .10, X ? 1.2 : .8); return { s, pk, sh, g, b, jet: X ? 2 : 1, src: [s] };
  }
  lift(t) { const r = this.run; this.run = null; const g = r.b || r.g, T = r.jet === 2 ? .16 : r.jet ? .014 : .018; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, T); if (r.jet) { r.s.playbackRate.setTargetAtTime(r.jet === 2 ? .55 : 1.2, t, T * 1.5); if (r.jet === 2) r.sh.gain.setTargetAtTime(-22, t, .12); } else if (r.K.wet && r.trip > .02) this.glup(t + .01, .045 * r.K.wet); for (const s of r.src) s.stop(t + T * 8); }
  // burbuja: una nota corta que sube
  glup(t, g) { const c = this.c, o = c.createOscillator(), a = c.createGain(), f = hz(260, 760), T = hz(.014, .034); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * hz(1.35, 2), t + T); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + T * .25); a.gain.exponentialRampToValueAtTime(.0004, t + T); o.connect(a).connect(this.hub); o.start(t); o.stop(t + T + .01); }
  squeak(t, g) {   // fieltro que se pega y se suelta: casi una nota, con temblor
    const c = this.c, T = hz(.045, .15), o = c.createOscillator(), a = c.createGain(), W = this.keep('chill', () => c.createPeriodicWave(new Float32Array(5), new Float32Array([0, 1, .42, .30, .08]))), f = hz(2500, 3250), n = 18, F = new Float32Array(n), A = new Float32Array(n), dr = hz(-.07, .09); for (let i = 0; i < n; i++) { const u = i / (n - 1); F[i] = f * (1 + dr * u + (R() - .5) * .022); A[i] = g * Math.sin(Math.PI * u) ** .6 * hz(.35, 1); } A[0] = A[n - 1] = 0; o.setPeriodicWave(W); o.frequency.setValueCurveAtTime(F, t, T); a.gain.setValueCurveAtTime(A, t, T); o.connect(a).connect(this.hub); o.start(t); o.stop(t + T + .01);
  }
  // ── Manos ─────────────────────────────────────────────────────────────────
  // la canica: golpes secos apagados por la pintura, en racimos al ritmo del brazo. hz es el vaivén de la mano, para que suene donde se ve
  balls() { return this.keep('canica', () => Array.from({ length: 14 }, () => this.buf(this.c.sampleRate * .085 | 0, (d, sr) => { const b = hz(.75, 1.35); this.modes(d, sr, 0, [[hz(105, 165), .05, .016], [hz(230, 290), .05, .011], ...LATA.map(([f, a]) => [f * hz(.994, 1.006), a * (.12 + 1.2 * R() ** 1.6) * (f > 3000 ? b * (f < 4300 ? .72 : 1) : .66), .0074 * Math.pow(2200 / f, .4) * hz(.7, 1.35)])], 1); let y = 0; for (let i = 0; i < sr * .003; i++) { const x = R() * 2 - 1; d[i] += (x - y) * 1.5 * Math.exp(-i / sr / .0006); y = x; } this.norm(d); }))); }
  shake(T = .9, f = 4.7, k) {
    if (!this.c) return; const pen = /^(bala|bisel|ancho|jumbo|dripstick)$/.test(k), B = this.balls(), t0 = this.c.currentTime + .01, h = .5 / f, n = Math.max(2, Math.round(T / h)), lv = pen ? .22 : .8, rt = pen ? 1.55 : 1, go = (t, g) => this.play(B, t0 + t, lv * g, rt * hz(.985, 1.015), .18 + (R() - .5) * .1);
    if (k && !pen) { if (!/^mop|squee/.test(k)) return false; for (let i = 0; i < n; i++) { this.glup(t0 + h * (i + .5), hz(.02, .05)); if (R() < .6) this.glup(t0 + h * (i + .7), hz(.01, .03)); } return true; }   // los mops no llevan canica: solo tinta que va y viene
    for (let k = 0; k < n; k++) { const t = h * (k + .5) + hz(-.010, .012), g = hz(.45, 1) * Math.min(1, .55 + k * .2); go(t, g); let u = t + hz(.016, .042), q = g * hz(.25, .7), m = R() * 4 | 0; while (m-- && u < h * (k + 1.35)) { go(u, q); u += hz(.013, .036); q *= hz(.4, .85); } }
    let u = h * n + hz(.02, .05), q = .26; for (let i = 0; i < 4; i++) { go(u, q); u += hz(.045, .1); q *= hz(.45, .75); }   // la canica se asienta
    const c = this.c, s = this.loop(1), b = c.createBiquadFilter(), a = c.createGain(); b.type = 'bandpass'; b.frequency.value = 480; b.Q.value = .8; a.gain.setValueAtTime(0, t0); for (let k = 0; k < n; k++) { a.gain.linearRampToValueAtTime(.014 * hz(.6, 1), t0 + h * (k + .6)); a.gain.linearRampToValueAtTime(.003, t0 + h * (k + 1)); } a.gain.linearRampToValueAtTime(0, t0 + h * n + .08); s.connect(b).connect(a).connect(this.hub); s.stop(t0 + h * n + .1);   // la pintura que va y viene
  }
  // coger algo del estuche
  grab(k) {
    if (!this.c || this.c.currentTime - (this.gt ?? -9) < .22) return; this.gt = this.c.currentTime; const t = this.gt, B = (n, g, r, at = .12) => { const b = this.balls(); let u = t + at; for (let i = 0; i < n; i++) { this.play(b, u, g * hz(.3, 1), r * hz(.97, 1.03), .18); u += hz(.018, .06); } };
    if (k === 'lata') return B(4, .13, 1); if (k === 'cap') { this.hit('plas', .7); return this.hit('plas', 1, hz(.10, .13), '', .82); } if (KIT[k]) this.tex(KIT[k].t); this.grain();
    if (k === 'tiza' || k === 'barra') return this.hit('palo', .5, 0, '', 1.5); if (k === 'rayador') return this.hit('acero', .8); if (k === 'brocha') { this.hit('palo', .8); return this.hit('cerdas', .8, .06); } if (k === 'rodillo') { this.hit('rodillo', .7); this.hit('aro', .35, .02, '', .6); return this.hit('palo', .8, .12, '', .8); } if (k === 'extintor') { this.tex('rugido'); this.hit('aro', 1); this.hit('aro', .6, .07, '', 1.12); return this.hit('rodillo', .8, .16); }
    // tapa que salta: chasquido y aire. Los de pintura llevan canica
    this.hit('plas', .9); this.glup(t + .012, .10); if (!/^mop|squee/.test(k)) B(3, .05, 1.55, .14); else this.glup(t + .16, .05);
  }
  ping(f, t, g = .12, dur = .05) { const c = this.c, o = c.createOscillator(), a = c.createGain(), b = c.createBiquadFilter(); o.type = 'square'; o.frequency.value = f; b.type = 'bandpass'; b.frequency.value = f * 1.7; b.Q.value = 5; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0005, t + dur); o.connect(b).connect(a).connect(this.hub); o.start(t); o.stop(t + dur); }
  click() { this.hit('dedo'); }
  bounce(v) { this.hit('bote', Math.min(1, v * .14)); }
  // obturador: dos golpes secos y un poco de aire
  shutter() { if (!this.c) return; const c = this.c, t = c.currentTime; for (const [d, f, g] of [[0, 3200, .5], [.07, 2100, .34]]) { const s = c.createBufferSource(), b = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 1.1; a.gain.setValueAtTime(g, t + d); a.gain.exponentialRampToValueAtTime(.001, t + d + .045); s.connect(b).connect(a).connect(this.hub); s.start(t + d, Math.random()); s.stop(t + d + .06); } this.ping(420, t + .004, .1, .03); }
  // cartón: roce al desenrollar, golpes de cinta y tirón al despegar
  card(k, T = 1, dly = 0) {
    if (!this.c) return; const c = this.c, t = c.currentTime + dly, s = this.loop(k === 'peel' ? .9 : .7), b = c.createBiquadFilter(), g = c.createGain(); b.type = 'bandpass'; b.Q.value = .8; b.frequency.setValueAtTime(k === 'peel' ? 900 : 1500, t); b.frequency.linearRampToValueAtTime(k === 'peel' ? 3400 : 750, t + T); g.gain.setValueAtTime(0, c.currentTime); g.gain.setValueAtTime(0, t); const n = Math.ceil(T * 24); for (let i = 0; i <= n; i++) g.gain.linearRampToValueAtTime(i === n ? 0 : (k === 'peel' ? .10 : .075) * (.35 + Math.random() * .65) * Math.sin((i + .6) / (n + 1) * Math.PI) ** .5, t + T * (i + .5) / n); s.connect(b).connect(g).connect(this.hub); s.stop(t + T + .2);
    if (k === 'roll') { const m = Math.max(2, Math.round(T * 4)); for (let i = 0; i < m; i++) { this.ping(210 + Math.random() * 90, t + T * (i + .7) / m, .16, .05); this.ping(2600 + Math.random() * 900, t + T * (i + .7) / m, .035, .03); } } else this.ping(150, t + T, .12, .09);
  }
  // Ambiente: solo sonidos sueltos y suaves. Nada de ruido continuo, que suena a viento y cansa.
  note(f, t, dur, g, { type = 'sine', to = f, cut = 0 } = {}) { const c = this.c, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + dur); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + Math.min(.03, dur * .3)); a.gain.linearRampToValueAtTime(0, t + dur); let n = o; if (cut) { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = cut; n = o.connect(b); } n.connect(a).connect(this.am.g); o.start(t); o.stop(t + dur + .02); }
  bird(g) { const c = this.c, n = 2 + Math.random() * 4 | 0, b = 2700 + Math.random() * 1500; for (let i = 0; i < n; i++) this.note(b, c.currentTime + i * .13, .09, g, { to: b * (.75 + Math.random() * .5) }); }
  ambient(k) {
    this.want = k; if (!this.c) return; const c = this.c, t = c.currentTime; clearTimeout(this.ev); if (this.am) { const o = this.am; o.g.gain.setTargetAtTime(0, t, .3); setTimeout(() => o.g.disconnect(), 2000); }
    const g = c.createGain(); g.gain.value = 1; g.connect(this.amb); this.am = { g }; this.room(k);
    const E = {
      metro: [[5, 11], () => { const q = c.currentTime, f = 900 + R() * 500; for (let i = 0; i < 4; i++) this.note(f, q + i * .19, .1, .05 * .45 ** i, { to: f * 1.5 }); }],   // gota y su eco
      valla: [[9, 22], () => { const q = c.currentTime; if (R() < .45) { const d = .18 + R() * .3; for (const f of [392, 494]) this.note(f, q, d, .012, { type: 'triangle', cut: 700 }); } else for (let i = 0; i < 5; i++) this.note(4100, q + i * .07, .04, .006); }],   // bocina lejana o grillo
      mural: [[4, 10], () => this.bird(.014)],
      casa: [[6, 15], () => { if (R() < .6) this.bird(.008); else { const q = c.currentTime, f = 150 + R() * 60; this.note(f, q, .28, .03, { type: 'triangle', to: f * 1.25, cut: 600 }); } }],   // pájaro fuera o madera que cruje
    }[k]; if (!E) return; const [[a, b], fn] = E, next = () => { this.ev = setTimeout(() => { if (!document.hidden && c.state === 'running') fn(); next(); }, (a + R() * (b - a)) * 1000); }; next();
  }
  // el eco del lugar: largo bajo tierra, corto entre paredes, casi nada al aire libre
  room(k) { const c = this.c, L = LUGAR[k]; this.cv?.disconnect(); this.cv = null; this.ec.gain.value = 0; if (!L || !c.createConvolver) return; const [T, g, dl] = L, sr = c.sampleRate, n = sr * (T * .8 + dl) | 0, b = c.createBuffer(2, n, sr), o = sr * dl | 0; for (let h = 0; h < 2; h++) { const d = b.getChannelData(h); let y = 0; for (let i = o; i < n; i++) { const u = (i - o) / sr, w = Math.exp(-6.9 * u / T), p = .25 + .55 * Math.min(1, u / T * 1.6); y = (R() * 2 - 1) * (1 - p) + y * p; d[i] = y * w; } for (let i = 0; i < 6; i++) d[o + sr * T * .12 * R() | 0] += (R() - .5) * 1.4; } const v = this.cv = c.createConvolver(); v.buffer = b; this.ec.connect(v); v.connect(this.fx); this.ec.gain.value = g; }
  // volúmenes de 0 a 1; al cuadrado, para que el recorrido se oiga parejo
  volume(v) { Object.assign(this.vol, v); if (!this.c) return; const t = this.c.currentTime, q = x => x * x; this.out.gain.setTargetAtTime(this.muted ? 0 : q(this.vol.all) * 1.25, t, .03); this.fx.gain.setTargetAtTime(q(this.vol.fx) * 1.56, t, .03); this.amb.gain.setTargetAtTime(q(this.vol.amb) * 2, t, .03); }
  mute(m) { this.muted = m; this.volume(); }
}

// una sola mesa de sonido para el menú y el juego
export const sound = new Sound();
