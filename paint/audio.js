// Todo lo que se oye al pintar son grabaciones reales; la lista está en assets/sonidos.txt. Van juntas en un archivo:
// primero los roces, que se repiten en bucle sin costura, y después los golpes sueltos, con varias tomas de cada uno.
const SRC = new URL('assets/sonidos.mp3?v=1', import.meta.url).href, PULSO = .05;
// [segundo en que empieza, cuánto dura]
const LAZO = { fieltro: [.24, 5], ancho: [5.45, 4], vidrio: [9.66, 4.5], mojado: [14.37, 5], trapo: [19.58, 4], bola: [23.79, 4], cera: [28, 5], tiza: [33.21, 4], raya: [37.42, 5], chapa: [42.63, 4], cerdas: [46.84, 4.5], lana: [51.55, 5], chorro: [56.76, 6], rugido: [62.97, 2.5] };
const TOMA = {
  chilla: [[65.59, .244], [65.884, .284], [66.218, .164], [66.432, .204], [66.686, .304], [67.04, .264], [67.354, .224], [67.628, .174], [67.852, .204], [68.106, .244], [68.4, .144], [68.594, .344]],
  tVidrio: [[68.988, .073], [69.111, .073], [69.234, .073], [69.357, .073], [69.48, .073], [69.603, .073]],
  tFieltro: [[69.726, .063], [69.839, .063], [69.952, .063], [70.065, .063], [70.178, .063], [70.291, .063]],
  apriete: [[70.404, .194], [70.648, .194], [70.892, .194], [71.136, .194], [71.38, .194], [71.624, .194], [71.868, .194]],
  tMojado: [[72.112, .113], [72.275, .113], [72.438, .113], [72.601, .113], [72.764, .113]],
  chapoteo: [[72.927, 1.51], [74.487, 1.51], [76.047, 1.51]],
  tCera: [[77.607, .073], [77.73, .073], [77.853, .073], [77.976, .073]],
  tTiza: [[78.099, .103], [78.252, .103], [78.405, .103], [78.558, .103], [78.711, .103], [78.864, .103], [79.017, .103], [79.17, .103]],
  tRaya: [[79.323, .082], [79.455, .082], [79.587, .082], [79.719, .082], [79.851, .082]],
  tCerdas: [[79.983, .073], [80.106, .073], [80.229, .073], [80.352, .073], [80.475, .073]],
  agita: [[80.598, 1.98], [82.628, 1.9], [84.578, 1.82], [86.448, 1.81]],
  canica: [[88.308, .069], [88.427, .069], [88.546, .069], [88.665, .069], [88.784, .069], [88.903, .069], [89.022, .069], [89.141, .069], [89.26, .069], [89.379, .069], [89.498, .069], [89.617, .069]],
  bote: [[89.736, .343], [90.129, .343], [90.522, .343], [90.915, .343], [91.308, .343]],
  tapa: [[91.701, .204], [91.955, .24]],
  clic: [[92.245, .032], [92.327, .032]],
  obtura: [[92.409, .303]],
  metal: [[92.762, .243], [93.055, .243], [93.348, .243], [93.641, .243]],
  carton: [[93.934, 1.72], [95.704, 1.17], [96.924, 1.32]],
  cinta: [[98.294, .51], [98.854, .21], [99.114, .14], [99.304, .13]]
};
const VAIVEN = [[3.11, .05], [3.03, .037], [3.36, .06], [2.96, .152]], CUERPO = 1.15;   // de cada tanda de agitado: vaivenes por segundo de la mano y momento del primer golpe; y cuánto dura antes de que la canica se asiente
// en: roce en lo áspero · liso: roce en metal, vidrio y azulejo · g: nivel · r: tono · sq: chillidos por metro · wet: tinta suelta · tap: cómo toca
const KIT = {
  bala: { en: 'fieltro', liso: 'vidrio', g: .42, r: 1.12, sq: 1.1, tap: 'tFieltro' }, bisel: { en: 'fieltro', liso: 'vidrio', g: .47, r: 1, sq: 1, tap: 'tFieltro' }, ancho: { en: 'ancho', liso: 'vidrio', g: .52, r: .92, sq: .8, tap: 'tFieltro' }, jumbo: { en: 'ancho', liso: 'vidrio', g: .55, r: .8, sq: .5, tap: 'tFieltro' },
  mop: { en: 'mojado', g: .34, r: 1, wet: 1, tap: 'tMojado' }, mopx: { en: 'mojado', g: .40, r: .86, wet: 1.2, tap: 'tMojado' }, squeezer: { en: 'mojado', g: .36, r: .94, wet: 1.5, tap: 'tMojado' }, dripstick: { en: 'bola', g: .34, r: 1, wet: .35, tap: 'tCera' },
  barra: { en: 'cera', g: .35, r: .94, tap: 'tCera' }, tiza: { en: 'tiza', g: .26, r: 1, tap: 'tTiza' }, rayador: { en: 'raya', liso: 'chapa', g: .43, r: 1, tap: 'tRaya' },
  brocha: { en: 'cerdas', g: .48, r: 1, tap: 'tCerdas' }, rodillo: { en: 'lana', g: .62, r: 1, tap: 'tMojado', tr: .62 }, trapo: { en: 'trapo', g: .30, r: 1, tap: 'tMojado', tr: .8 }
};
const GOLPE = { tFieltro: .15, tVidrio: .15, tMojado: .16, tCera: .14, tTiza: .20, tRaya: .14, tCerdas: .12 };
// qué pone lo que hay debajo: pk: resonancia de la chapa o la tabla (Hz, dB) · hi: brillo · sq: cuánto chilla el fieltro
const MAT = { muro: { pk: [300, 0], hi: 0, sq: .03 }, metal: { liso: 1, pk: [330, 6], hi: 1, sq: .5 }, vidrio: { liso: 1, pk: [900, 2], hi: 1, sq: 1 }, azulejo: { liso: 1, pk: [700, 1], hi: 1, sq: .45 }, madera: { pk: [240, 5], hi: -2, sq: .04 }, tela: { pk: [300, 0], hi: -9, sq: 0 } };
const LUGAR = { metro: [1.7, .20, .012], casa: [.50, .13, .004], mural: [.16, .06, .009], valla: [.10, .025, .006] };   // eco de cada sitio: segundos, cuánto y retraso
const NIVEL = 4, SISEO = 4.7, FUERZA = 4.1;   // para que todo quede al mismo volumen
const R = Math.random, hz = (a, b) => a + R() * (b - a);

export class Sound {
  constructor() { this.muted = false; this.vol = { all: .8, fx: .8, amb: .4 }; this.kind = null; this.z = 0; }
  // se puede pedir antes de que haya permiso para sonar: descarga y descomprime por su cuenta
  load() {
    return this.wait ||= (async () => {
      const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, r = await fetch(SRC); if (!r.ok) throw new Error('sonidos ' + r.status); const b = await r.arrayBuffer(), S = await new Promise((ok, no) => { const p = new O(1, 1, 44100).decodeAudioData(b, ok, no); p?.catch?.(no); });
      // cada navegador añade un silencio distinto al abrir un mp3: el pulso del principio dice cuánto
      const d = S.getChannelData(0); let i = 0; while (i < 22050 && Math.abs(d[i]) < .45) i++; this.z = i < 22050 ? i / S.sampleRate - PULSO : 0; return this.S = S;
    })().catch(e => { this.wait = null; console.warn('Sin sonidos:', e.message); });
  }
  start(ctx) {
    this.load(); if (this.c) { this.c.resume?.(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C && !ctx) return; const c = this.c = ctx || new C(); this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination); for (const k of ['fx', 'amb']) { this[k] = c.createGain(); this[k].connect(this.out); } this.volume();
    this.hub = c.createGain(); this.hub.connect(this.fx); this.ec = c.createGain(); this.ec.gain.value = 0; this.hub.connect(this.ec);
    if (this.want) this.ambient(this.want);
  }
  // una toma suelta. i: cuál (al azar) · off: segundos que se salta · T: segundos que dura, apagándose
  play(k, { t = this.c.currentTime, g = 1, r = 1, pan = 0, i = -1, off = 0, T = 0 } = {}) {
    const L = TOMA[k]; if (!this.S || !L) return; if (i < 0) { i = R() * L.length | 0; if (L.length > 2 && L.last === i) i = (i + 1) % L.length; L.last = i; }   // nunca dos veces seguidas la misma
    const c = this.c, s = c.createBufferSource(), a = c.createGain(), [o, d] = L[i], n = d - off; t = Math.max(t, c.currentTime); s.buffer = this.S; s.playbackRate.value = r; a.gain.setValueAtTime(g, t); if (off) { a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .012); } if (T && T < n / r) { a.gain.setValueAtTime(g, t + T * .6); a.gain.linearRampToValueAtTime(0, t + T); }
    let q = s.connect(a); if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; q = q.connect(p); } q.connect(this.hub); s.start(t, o + off + this.z, T ? Math.min(n, T * r) : n); return s;
  }
  loop(k, t) { const s = this.c.createBufferSource(), [a, d] = LAZO[k]; s.buffer = this.S; s.loop = true; s.loopStart = a + this.z; s.loopEnd = a + d + this.z; s.start(t, a + this.z + R() * d * .98); return s; }
  // ── Pintar ────────────────────────────────────────────────────────────────
  // se llama en cada cuadro: k: herramienta (null: lata) · d, w: distancia y ancho del chorro · v: metros por segundo · p: presión · mat: qué hay debajo
  work(on, o) {
    if (!this.c || !this.S) return; const t = this.c.currentTime, k = o.erase ? 'trapo' : o.k || 'lata'; if (this.run && (!on || this.kind !== k)) this.lift(t); if (!on) return; if (!this.run) { this.kind = k; this.run = k === 'lata' || k === 'extintor' ? this.jet(k, t) : this.rub(k, o, t); this.v = 0; } const r = this.run, v = this.v += (Math.min(3.2, o.v || 0) - this.v) * .45, to = (p, x, s = .03) => p.setTargetAtTime(x, t, s);
    if (k === 'lata') { const w = Math.min(1, o.w * 9), near = Math.min(1, .05 / Math.max(.015, o.d)); to(r.g.gain, r.G * (.42 + .5 * w)); to(r.s.playbackRate, 1.06 - .30 * w + .03 * v, .05); to(r.sh.gain, 1 - 7 * w); to(r.pk.gain, 1 + 6 * w + 3 * near); to(r.pk.frequency, 1500 - 800 * w); return; }
    if (k === 'extintor') return;
    const K = r.K, M = MAT[o.mat] || MAT.muro, P = .8 + .45 * (o.p || 0); if (r.M !== M) { r.M = M; to(r.pk.gain, M.pk[1]); to(r.pk.frequency, M.pk[0]); if (r.b) { to(r.a.g.gain, M.liso ? 0 : 1, .02); to(r.b.g.gain, M.liso ? 1 : 0, .02); } }
    to(r.g.gain, r.G * P * (v < .012 ? 0 : Math.pow(Math.min(1.7, v / .7), .72)), .022); for (const q of r.src) to(q.playbackRate, K.r * (.82 + .19 * Math.min(2, v)) * (1.04 - .12 * (o.p || 0)), .03); to(r.sh.gain, M.hi - 5 + 5 * Math.min(1.7, v)); r.trip += v * (o.dt || .016);
    // chillidos del fieltro en lo liso y tinta que se escurre: van por metros recorridos, no por reloj
    if (r.trip > r.next) { const T = r.trip; if (K.wet) { r.next = T + hz(.10, .34) / K.wet; this.play('apriete', { g: hz(.05, .15) * Math.min(1.3, K.wet) * P, r: hz(.75, 1.15) * K.r, pan: hz(-.1, .1) }); } else { r.next = T + Math.min(4, -Math.log(1 - R() * .98) / ((K.sq || 0) * M.sq + .001)); if (T > .02 && v > .1 && v < 1.9) this.play('chilla', { g: hz(.03, .085) * (K.g / .47), r: hz(.92, 1.12) * Math.sqrt(K.r) }); } }
  }
  // roce: la grabación de la herramienta → resonancia de lo que hay debajo → brillo según la velocidad
  rub(k, o, t) {
    const c = this.c, K = KIT[k] || KIT.bisel, M = MAT[o.mat] || MAT.muro, pk = c.createBiquadFilter(), sh = c.createBiquadFilter(), g = c.createGain(), src = [], capa = (l, on) => { const s = this.loop(l, t), q = c.createGain(); q.gain.value = on ? 1 : 0; s.connect(q).connect(pk); src.push(s); return { g: q }; }; pk.type = 'peaking'; pk.Q.value = 1.1; pk.frequency.value = M.pk[0]; pk.gain.value = M.pk[1]; sh.type = 'highshelf'; sh.frequency.value = 3200; sh.gain.value = M.hi - 4; g.gain.value = 0; pk.connect(sh).connect(g).connect(this.hub);
    const a = capa(K.en, !K.liso || !M.liso), b = K.liso && capa(K.liso, M.liso), tp = K.tap === 'tFieltro' && M.liso ? 'tVidrio' : K.tap; this.play(tp, { t, g: GOLPE[tp] * (.75 + .5 * (o.p || 0)) * (K.tr ? .9 : 1), r: hz(.95, 1.05) * (K.tr || Math.sqrt(K.r)) }); return { K, M, a, b, pk, sh, g, G: K.g * NIVEL, trip: 0, next: K.wet ? .05 : hz(.03, .5), src };
  }
  // chorro: válvula, golpe de presión y siseo. El extintor es lo mismo, con tripas
  jet(k, t) {
    const c = this.c, X = k === 'extintor', s = this.loop(X ? 'rugido' : 'chorro', t), pk = c.createBiquadFilter(), sh = c.createBiquadFilter(), g = c.createGain(), b = c.createGain(), G = X ? FUERZA : SISEO; pk.type = 'peaking'; pk.Q.value = X ? .8 : .6; pk.frequency.value = X ? 220 : 1300; pk.gain.value = X ? 2 : 3; sh.type = 'highshelf'; sh.frequency.value = X ? 2500 : 5200; sh.gain.value = 0; g.gain.value = G * (X ? .66 : .5); b.gain.setValueAtTime(0, t); b.gain.linearRampToValueAtTime(X ? 1.7 : 1.35, t + (X ? .05 : .009)); b.gain.setTargetAtTime(1, t + (X ? .06 : .012), X ? .16 : .03); s.connect(pk).connect(sh).connect(g).connect(b).connect(this.hub);
    this.play(X ? 'metal' : 'clic', { t, g: X ? .16 : .10, r: X ? .7 : .8 }); return { s, pk, sh, g, b, G, jet: X ? 2 : 1, src: [s] };
  }
  lift(t) { const r = this.run; this.run = null; const g = r.b && r.jet ? r.b : r.g, T = r.jet === 2 ? .16 : r.jet ? .014 : .018; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, T); if (r.jet) { r.s.playbackRate.setTargetAtTime(r.jet === 2 ? .55 : 1.2, t, T * 1.5); if (r.jet === 2) r.sh.gain.setTargetAtTime(-22, t, .12); } else if (r.K.wet && r.trip > .02) this.play('apriete', { t: t + .01, g: .14 * Math.min(1.3, r.K.wet), r: hz(.8, 1.1) }); for (const s of r.src) s.stop(t + T * 8); }
  // ── Manos ─────────────────────────────────────────────────────────────────
  // agitar: el final de una tanda grabada, con la canica asentándose. Devuelve los vaivenes por segundo, para que la mano vaya con lo que suena; 0 si esa herramienta no se agita
  shake(T = .9, k) {
    const pen = /^(bala|bisel|ancho|jumbo|dripstick)$/.test(k), mop = /^(mop|mopx|squeezer)$/.test(k); if (k && !pen && !mop) return 0; if (!this.c) return 3; if (!this.S) { const t = performance.now(); this.load().then(() => { if (this.S && performance.now() - t < 1500) this.shake(T, k); }); return 3; }
    if (mop) { this.play('chapoteo', { g: .12, r: hz(.95, 1.1), T: T + .12, pan: .18 }); for (let u = .08; u < T; u += 1 / 6) this.play('chapoteo', { t: this.c.currentTime + u, off: hz(.1, .8), T: .13, g: hz(.08, .16), r: hz(.9, 1.2), pan: .18 }); return 3; }   // los mops no llevan canica: solo tinta que va y viene
    const i = R() * VAIVEN.length | 0, r = (pen ? 1.45 : 1) * hz(.98, 1.03), [f, u] = VAIVEN[i], h = .5 / f, a = u - h / 2; let off = a + Math.round((CUERPO - T * r - a) / h) * h; while (off < 0) off += h;   // la canica golpea cuando la mano llega al final de cada vaivén
    this.play('agita', { i, r, off, g: pen ? .42 : 1.1, pan: .18 }); return f * r;
  }
  // coger algo del estuche
  grab(k) {
    if (!this.c || !this.S || this.c.currentTime - (this.gt ?? -9) < .22) return; const t = this.gt = this.c.currentTime, p = (n, d, g, r = 1, i = -1) => this.play(n, { t: t + d, g, r: r * hz(.97, 1.03), i, pan: .12 }), B = (n, g, r, u = .12) => { while (n--) { p('canica', u, g * hz(.3, 1), r); u += hz(.03, .08); } };
    if (k === 'lata') return B(4, .17, 1); if (k === 'cap') { p('clic', 0, .5); return p('tapa', .10, .6, 1.1, 1); }
    if (k === 'tiza' || k === 'barra') return p(k === 'tiza' ? 'tTiza' : 'tCera', 0, .3, 1.3); if (k === 'rayador') return p('tRaya', 0, .14, 1.15); if (k === 'brocha') { p('tCera', 0, .4, .8); return p('tCerdas', .07, .36); } if (k === 'rodillo') { p('metal', 0, .12, 1.25); p('tCera', .10, .4, .7); return p('tMojado', .14, .24, .7); } if (k === 'extintor') { p('metal', 0, .3, .8); return p('metal', .13, .2, .95); }
    p('tapa', 0, .75, 1, 0); /^(mop|mopx|squeezer)$/.test(k) ? p('apriete', .20, .32) : B(3, .15, 1.45, .24);   // la tapa que salta; los de pintura llevan canica
  }
  click() { if (this.c) this.play('clic', { g: .45, r: hz(.96, 1.04) }); }
  bounce(v) { if (this.c) this.play('bote', { g: Math.min(1, v * .14) * .55, r: hz(.96, 1.04) }); }
  shutter() { if (this.c) this.play('obtura', { g: .17 }); }
  // cartón: roce al desenrollar, golpes de cinta y tirón al despegar
  card(k, T = 1, dly = 0) {
    if (!this.c || !this.S) return; const t = this.c.currentTime + dly; if (T < .3) return this.play('carton', { t, i: 0, off: .14, T: T + .08, g: .2, r: 1.1 });   // algo pequeño: el celular que sale del bolsillo
    const i = T > 1.05 ? 0 : k === 'peel' ? 2 : 1, d = TOMA.carton[i][1]; this.play('carton', { t, i, r: Math.max(.85, Math.min(1.35, d / T)), T, g: .26 });
    if (k === 'peel') return this.play('cinta', { t, i: 0, g: .22, r: Math.max(.8, Math.min(1.2, .5 / T)) }); const m = Math.max(2, Math.round(T * 3)); for (let q = 0; q < m; q++) this.play('cinta', { t: t + T * (q + .7) / m, i: 1 + q % 3, g: .12, r: hz(.95, 1.1) });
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
