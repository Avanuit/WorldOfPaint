// Modo stencil: elegir regla o plantilla, marcar dónde va el cartón, pintarlo y retirarlo.
import * as THREE from 'three';
import { Cards, plan, sheet } from './cards.js';
import * as store from './store.js';

const clamp = THREE.MathUtils.clamp, V = () => new THREE.Vector3(), KRAFT = [190, 146, 98];
export const RULES = [['linea', 'Línea'], ['doble', 'Doble'], ['borde', 'Borde'], ['circulo', 'Círculo'], ['aro', 'Aro']], THICK = [.004, .5];
export const cm = v => (v * 100).toFixed(v < .1 ? 1 : 0).replace('.', ',') + ' cm', mt = v => v < 1 ? cm(v) : v.toFixed(2).replace('.', ',') + ' m';

// ── Plantillas incluidas: dibujos propios, recortados con el mismo motor que tus imágenes ──
const poly = (x, n, r, r2, a = -Math.PI / 2) => { x.beginPath(); const N = r2 ? n * 2 : n; for (let i = 0; i < N; i++) { const q = r2 && i % 2 ? r2 : r, t = a + i * 2 * Math.PI / N; x.lineTo(Math.cos(t) * q, Math.sin(t) * q); } x.closePath(); };
const SHAPES = {
  estrella: ['Estrella', x => { poly(x, 5, 230, 96); x.fill(); }],
  rayo: ['Rayo', x => { x.beginPath(); [[50, -240], [-150, 40], [-20, 40], [-60, 240], [150, -60], [20, -60], [110, -240]].forEach(p => x.lineTo(...p)); x.fill(); }],
  corazon: ['Corazón', x => { x.beginPath(); x.moveTo(0, 210); x.bezierCurveTo(-330, -30, -210, -280, 0, -110); x.bezierCurveTo(210, -280, 330, -30, 0, 210); x.fill(); }],
  corona: ['Corona', x => { x.beginPath(); [[-210, 110], [-235, -130], [-110, -10], [0, -190], [110, -10], [235, -130], [210, 110]].forEach(p => x.lineTo(...p)); x.fill(); x.fillRect(-210, 135, 420, 45); for (const [a, b] of [[-235, -165], [0, -225], [235, -165]]) { x.beginPath(); x.arc(a, b, 24, 0, 7); x.fill(); } }],
  flecha: ['Flecha', x => { x.beginPath(); [[-240, -52], [40, -52], [40, -150], [240, 0], [40, 150], [40, 52], [-240, 52], [-170, 0]].forEach(p => x.lineTo(...p)); x.fill(); }],
  ojo: ['Ojo', x => { x.beginPath(); x.moveTo(-240, 0); x.quadraticCurveTo(0, -230, 240, 0); x.quadraticCurveTo(0, 230, -240, 0); x.arc(0, 0, 84, 0, 7, true); x.fill('evenodd'); x.beginPath(); x.arc(0, 0, 50, 0, 7); x.fill(); x.lineWidth = 16; for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(i * 78, -128 + Math.abs(i) * 24); x.lineTo(i * 98, -190 + Math.abs(i) * 30); x.stroke(); } }],
  puntos: ['Trama de puntos', x => { for (let j = 0; j < 11; j++) for (let i = 0; i < 15 - j % 2; i++) { x.beginPath(); x.arc((i - 7 + j % 2 / 2) * 34, (j - 5) * 30, 3.5 + 11 * (1 - j / 11), 0, 7); x.fill(); } }],
  ladrillos: ['Ladrillos', x => { for (let j = 0; j < 6; j++) for (let i = 0; i < 5; i++) { const s = j % 2 ? 46 : 0, a = Math.max(-230, -230 + i * 92 - s), b = Math.min(230, -230 + (i + 1) * 92 - s - 10); if (b - a > 14) x.fillRect(a, -165 + j * 55, b - a, 45); } if (1) for (const j of [1, 3, 5]) x.fillRect(194, -165 + j * 55, 36, 45); }],
  panal: ['Panal', x => { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const a = i * 88 + (j & 1 ? 44 : 0), b = j * 76; if (Math.abs(a) > 200) continue; x.save(); x.translate(a, b); poly(x, 6, 43); x.fill(); x.restore(); } }],
  damero: ['Damero', x => { for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) if ((i + j) % 2) x.fillRect(-232 + i * 58, -116 + j * 58, 52, 52); }],
  hoja: ['Hoja', x => { for (let k = 0; k < 5; k++) { x.save(); x.translate(0, 120); x.rotate((k - 2) * .62); x.beginPath(); x.moveTo(0, -36); x.quadraticCurveTo(-62 + Math.abs(k - 2) * 10, -190 + Math.abs(k - 2) * 30, 0, -340 + Math.abs(k - 2) * 58); x.quadraticCurveTo(62 - Math.abs(k - 2) * 10, -190 + Math.abs(k - 2) * 30, 0, -36); x.fill(); x.restore(); } x.fillRect(-7, 118, 14, 90); }],
  salpicadura: ['Salpicadura', x => { let s = 23; const r = () => (s = s * 16807 % 2147483647) / 2147483647; x.beginPath(); for (let i = 0; i <= 90; i++) { const t = i / 90 * 6.2832, q = 120 + 26 * Math.sin(t * 3 + 1) + 20 * Math.sin(t * 7) + (i % 9 === 4 ? 62 : 0); x.lineTo(Math.cos(t) * q, Math.sin(t) * q); } x.fill(); for (let i = 0; i < 26; i++) { const t = r() * 6.2832, d = 175 + r() * 70, q = 4 + r() * 13; x.beginPath(); x.arc(Math.cos(t) * d, Math.sin(t) * d, q, 0, 7); x.fill(); } }],
};
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); f(x); return c; }, pix = c => { const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height); return { data: d.data, w: c.width, h: c.height }; };
const drawShape = f => canvas(560, 560, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 560, 560); x.fillStyle = x.strokeStyle = '#000'; x.translate(280, 280); f(x); });

// una capa del recorte dibujada como cartón, con el hueco del color que toque
export function drawCard(cv, S, k, hole) {
  const q = Math.min(1, cv.width / S.w, cv.height / S.h), W = Math.max(1, Math.round(S.w * q)), H = Math.max(1, Math.round(S.h * q)), x = cv.getContext('2d'), im = x.createImageData(W, H), d = S.layers[k].sdf, at = (a, b) => d[Math.min(S.h - 1, b / q | 0) * S.w + Math.min(S.w - 1, a / q | 0)], e = 255 / 32 / Math.max(1, S.w / 1024) / q * .5;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = at(i, j), a = clamp((128 - v) / e + .5, 0, 1), sh = clamp((at(Math.max(0, i - 2 / 1), Math.max(0, j - 3)) - 128) / -e + .5, 0, 1), n = 1 + (Math.sin(i * 1.9) * .025 + ((i * 73 ^ j * 151) % 17) / 17 * .05 - .02), o = (j * W + i) * 4; for (let c = 0; c < 3; c++) { const b = hole ? hole[c] * (1 - .55 * sh) : 0; im.data[o + c] = KRAFT[c] * n * a + b * (1 - a); } im.data[o + 3] = hole ? 255 : a * 255; }
  x.clearRect(0, 0, cv.width, cv.height); x.putImageData(im, (cv.width - W) >> 1, (cv.height - H) >> 1);
}
// resultado al pintar todas las capas, de clara a oscura
export function drawResult(cv, S, cols) {
  const q = Math.min(1, cv.width / S.w, cv.height / S.h), W = Math.max(1, Math.round(S.w * q)), H = Math.max(1, Math.round(S.h * q)), x = cv.getContext('2d'), im = x.createImageData(W, H), e = 4 / q; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = (j * W + i) * 4, p = Math.min(S.h - 1, j / q | 0) * S.w + Math.min(S.w - 1, i / q | 0), g = ((i * 73 ^ j * 151) % 13) / 13 * 8; let c = [168 + g, 164 + g, 156 + g]; S.layers.forEach((l, k) => { const a = clamp((l.sdf[p] - 128) / e + .5, 0, 1) * .97, t = cols[Math.min(cols.length - 1, k)]; c = c.map((v, z) => v + (t[z] - v) * a); }); im.data.set([...c, 255], o); }
  x.clearRect(0, 0, cv.width, cv.height); x.putImageData(im, (cv.width - W) >> 1, (cv.height - H) >> 1);
}

export class Cut {
  constructor(a) {   // a: lo que el juego presta (ver main.js)
    this.a = a; this.cards = new Cards(a.renderer, a.world, a.sp, a.sound); this.on = null; this.A = null; this.own = []; this.sets = new Map(); this.col = new THREE.Color(); const p = a.prefs.cut || {}; this.p = { k: 'linea', t: .03, r: .25, h: .6, last: null, ...p }; this.w = null; this.jobs = new Map(); this.n = 0; this.ang = 0; this.ray = new THREE.Ray(); this.next = null;
    store.stencils().then(l => { this.own = [...this.own, ...l.filter(d => !this.own.some(o => o.id === d.id))].sort((x, y) => y.t - x.t); a.ui()?.cut(); }).catch(e => console.warn(e));
  }
  save() { const { k, t, r, h, last } = this.p; this.a.prefs.cut = { k, t, r, h, last }; this.a.savePrefs(); }
  // ── Recorte en segundo plano ──
  work(m) { if (!this.w) { this.w = new Worker(new URL('./stencil-worker.js', import.meta.url), { type: 'module' }); this.w.onmessage = e => { const j = this.jobs.get(e.data.n); this.jobs.delete(e.data.n); e.data.err ? j?.no(new Error(e.data.err)) : j?.ok(e.data.r); }; this.w.onerror = e => { for (const j of this.jobs.values()) j.no(new Error(e.message || 'worker')); this.jobs.clear(); this.w = null; }; } return new Promise((ok, no) => { const n = ++this.n; this.jobs.set(n, { ok, no }); this.w.postMessage({ ...m, n }); }); }
  async shape(id) { if (this.sets.has(id)) return this.sets.get(id); const s = SHAPES[id]; if (!s) return null; const r = await this.work({ id: 'f:' + id, img: pix(drawShape(s[1])), opt: { mode: 'silueta', detail: .9, bridge: .45, margin: .11 }, size: 1024 }); r.id = id; r.name = s[0]; this.sets.set(id, r); return r; }
  static get shapes() { return Object.entries(SHAPES).map(([id, s]) => ({ id, name: s[0] })); }
  async text(t, font) { await document.fonts.load(`700 200px ${font}`).catch(() => {}); const L = t.split('\n').slice(0, 4), px = 220, m = canvas(8, 8, () => {}).getContext('2d'); m.font = `700 ${px}px ${font}`; const w = Math.max(...L.map(l => m.measureText(l).width)), k = Math.min(1, 1500 / w), W = Math.ceil(w * k) + 60, H = Math.ceil(px * k * (L.length * 1.02 + .35)); const c = canvas(W, H, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#000'; x.font = `700 ${px * k}px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle'; L.forEach((l, i) => x.fillText(l, W / 2, px * k * (.65 + i * 1.02))); }); const r = await this.work({ id: 't:' + t + font, img: pix(c), opt: { mode: 'silueta', detail: .95, bridge: .4, margin: .07 }, size: 1024 }); if (r.empty) return null; r.name = t.replace(/\n/g, ' ').slice(0, 40); return r; }
  // imagen del jugador → píxeles listos para el taller
  async open(file) { const u = URL.createObjectURL(file), im = new Image(); try { im.src = u; await im.decode(); const w = im.naturalWidth || 800, h = im.naturalHeight || 800, k = 820 / Math.max(w, h), W = Math.max(8, Math.round(w * Math.min(k, /svg/.test(file.type) ? 9 : 1))), H = Math.max(8, Math.round(h * Math.min(k, /svg/.test(file.type) ? 9 : 1))), c = canvas(W, H, x => { x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, W, H); }); return { id: 'i:' + Date.now(), name: file.name.replace(/\.[^.]+$/, '').slice(0, 40), c }; } finally { URL.revokeObjectURL(u); } }
  build(src, opt, size = 1024) { const m = { id: src.id, opt, size }; if (this.sent !== src.id) { m.img = pix(src.c); this.sent = src.id; } return this.work(m).catch(e => { this.sent = null; throw e; }); }
  async keep(S) { const t = Date.now(), id = 'stencil:' + t + Math.random().toString(36).slice(2, 6), d = { id, t, name: S.name || 'Plantilla', w: S.w, h: S.h, layers: S.layers.map(l => ({ sdf: l.sdf, cut: l.cut })), mode: S.mode }; this.own.unshift(d); this.a.ui()?.cut(); try { await store.put(id, d); } catch (e) { console.warn(e); this.a.toast('Puedes usarla ahora, pero no se pudo guardar en este navegador'); } return d; }
  async drop(id) { this.own = this.own.filter(d => d.id !== id); if (this.on?.S?.id === id) this.stop(); if (this.p.last === id) this.p.last = null; this.a.ui()?.cut(); await store.put(id, null); }
  // ── Entrar y salir ──
  rule(k = this.p.k) { this.p.k = k; this.p.last = null; this.on = { rule: true }; this.A = null; this.save(); this.a.enter(); this.a.toast(this.a.touch ? k === 'circulo' || k === 'aro' ? 'Marca el centro y luego hasta dónde llega el radio' : k === 'borde' ? 'Marca dónde empieza el borde y dónde acaba: tapa el lado derecho' : 'Marca dónde empieza la línea y dónde acaba' : k === 'circulo' || k === 'aro' ? 'Clic en el centro y otro clic donde llegue el radio' : k === 'borde' ? 'Clic donde empieza el borde y clic donde acaba: tapa el lado derecho' : 'Clic donde empieza la línea y clic donde acaba · rueda: grosor'); }
  use(S) { if (!S?.layers?.length) return; this.p.last = S.id || null; this.on = { S, layer: 0 }; this.A = null; this.ang = 0; this.save(); this.a.enter(); this.a.toast('Clic para pegarla · rueda: tamaño · Mayús + rueda: girar'); }
  async again() { const id = this.p.last; if (!id) return this.rule(); const S = this.own.find(d => d.id === id) || await this.shape(id).catch(() => null); S ? this.use(S) : this.rule(); }
  stop() { if (!this.on) return; this.on = null; this.A = null; this.cards.preview(null); this.a.ui()?.measure(''); this.a.ui()?.tools(); }
  esc() { if (this.A) this.A = null; else this.stop(); }
  wheel(e) { const y = e.deltaY || e.deltaX; if (this.on.rule) { if (this.p.k === 'circulo') { this.p.r = clamp(this.p.r * Math.exp(-y * .0009), .03, 1.8); if (this.A) this.A.lock = true; } else this.p.t = clamp(this.p.t * Math.exp(-y * .0011), ...THICK); } else if (e.shiftKey) this.ang += Math.sign(y) * Math.PI / 36; else this.p.h = clamp(this.p.h * Math.exp(-y * .001), .08, 4); this.a.ui()?.thick(); clearTimeout(this.sv); this.sv = setTimeout(() => this.save(), 400); }
  setT(t) { this.p.t = clamp(t, ...THICK); this.a.ui()?.thick(); this.save(); }
  // ── Colocar ──
  point(hit) { if (!this.A) return hit?.p.clone(); const r = this.a.ray.ray, p = V(), pl = new THREE.Plane().setFromNormalAndCoplanarPoint(this.A.s.n, this.A.p); if (r.direction.dot(this.A.s.n) > -.03 || !r.intersectPlane(pl, p)) return hit?.p.clone(); const d = p.clone().sub(this.A.p), l = d.length(); if (l > 6) p.copy(this.A.p).addScaledVector(d, 6 / l); if (this.a.keys.ShiftLeft || this.a.keys.ShiftRight) { const x = d.dot(this.A.s.u), y = d.dot(this.A.s.v), a = Math.round(Math.atan2(y, x) / (Math.PI / 12)) * Math.PI / 12; p.copy(this.A.p).addScaledVector(this.A.s.u, Math.cos(a) * l).addScaledVector(this.A.s.v, Math.sin(a) * l); } return p; }
  shape3(hit) {   // el cartón que saldría ahora mismo
    if (!hit && !this.A) return null; const s = this.A?.s || hit.s, p = this.point(hit); if (!p) return null; const { k, t, r } = this.p; if (this.on.S) { const S = this.on.S, L = S.layers[this.on.layer], u = s.u.clone().applyAxisAngle(s.n, this.ang), h = this.p.h * (S.h >= S.w ? 1 : S.h / S.w); return { s, o: { ...sheet({ w: S.w, h: S.h }, p, u, h, this.cards.layer((S.id || S.name) + '#' + this.on.layer, L.sdf, S.w, S.h)), S, k: this.on.layer } }; }
    const round = k === 'circulo' || k === 'aro'; let A, B; if (!this.A) { A = p.clone(); B = p.clone(); if (round) B.addScaledVector(s.u, r); else { A.addScaledVector(s.u, -.16); B.addScaledVector(s.u, .16); } } else { A = this.A.p; B = round && this.A.lock ? A.clone().addScaledVector(s.u, r) : p; if (B.distanceTo(A) < .02) B = A.clone().addScaledVector(s.u, round ? r : .05); }
    return { s, o: plan({ k, t, u: s.u }, A, B, s.n) };
  }
  down(hit) { if (!hit) return; this.dn = null; if (this.on.S) { if (!this.a.touch) this.stick(hit); else this.dn = hit.p.clone(); return; } if (!this.A) { this.A = { s: hit.s, p: hit.p.clone() }; this.dn = hit.p.clone(); this.a.sound.click(); } else this.stick(hit); }
  up(hit) { if (!this.dn || !this.on) return; if (this.on.S) { this.stick(hit); this.dn = null; return; } const q = this.point(hit); if (q && this.A && q.distanceTo(this.dn) > .05) this.stick(hit); this.dn = null; }
  stick(hit) {
    const q = this.shape3(hit); if (!q) return; if (!this.a.near(q.o.c)) return this.a.toast('Eso queda muy lejos: acércate un poco'); if (this.on.rule && this.A && (this.p.k === 'circulo' || this.p.k === 'aro') && !this.A.lock) this.p.r = Math.max(.03, this.A.p.distanceTo(this.point(hit))); const c = this.cards.stick(q.o, q.s, this.a.from()); if (!c) { this.a.toast('Ahí no hay pared suficiente para pegar el cartón'); this.A = null; return; }
    c.info = q.o.S ? { S: q.o.S, k: q.o.k, h: q.o.h * 2 } : null; this.stop(); const m = c.info?.S.layers.length; this.a.toast(m > 1 ? `Capa ${c.info.k + 1} de ${m} · pinta encima${this.a.touch ? '' : ', Z para retirarla y L para la siguiente'}` : this.a.touch ? 'Pinta encima del cartón y retíralo arriba' : 'Pinta encima del cartón · Z para retirarlo'); this.a.ui()?.cards();
  }
  // siguiente capa, en el mismo sitio exacto
  layer() { const c = [...this.cards.list].reverse().find(k => k.info?.S.layers.length > 1) || (this.last?.info?.S.layers.length > 1 ? this.last : null); if (!c) return this.a.toast('Esa plantilla no tiene más capas'); const { S, k } = c.info, n = (k + 1) % S.layers.length; if (this.cards.list.includes(c)) this.cards.peel(c); const o = { ...c.place, layer: this.cards.layer((S.id || S.name) + '#' + n, S.layers[n].sdf, S.w, S.h), k: n, c: c.place.c.clone(), u: c.place.u.clone() }; setTimeout(() => { const q = this.cards.stick(o, c.base, this.a.from()); if (q) { q.info = { S, k: n, h: c.info.h }; this.last = q; this.a.toast(`Capa ${n + 1} de ${S.layers.length}`); } this.a.ui()?.cards(); }, 520); this.a.ui()?.cards(); }
  peel(hit, all) { const L = this.cards.list; if (!L.length) return this.a.toast('No hay cartones puestos · N para el modo stencil'); if (all) { for (const k of [...L]) this.cards.peel(k); } else { const c = this.cards.over(this.a.ray.ray, hit?.d ?? 40) || L[L.length - 1]; if (c.info) this.last = c; this.cards.peel(c); } this.a.ui()?.cards(); }
  clear() { this.stop(); this.last = null; this.cards.clear(); this.a.ui()?.cards(); }
  update(dt, now, hit) {
    this.cards.update(dt, now); if (!this.on) return; const q = this.shape3(hit), ui = this.a.ui(); if (!q) { this.cards.preview(null); ui?.measure(''); return; } const c = this.a.color(); this.col.setRGB(...c, THREE.SRGBColorSpace); this.cards.preview(q.o, q.s.n, this.col, !this.a.near(q.o.c));
    const { k, t } = this.p; ui?.measure(this.on.S ? mt(q.o.w * 2) + ' × ' + mt(q.o.h * 2) : k === 'borde' ? (this.A ? mt(q.o.size) : 'Borde') : k === 'circulo' ? '⌀ ' + mt(q.o.size) : k === 'aro' ? '⌀ ' + mt(q.o.size) + ' · ' + cm(t) : (this.A ? mt(q.o.size) + ' · ' : '') + 'grosor ' + cm(t));
  }
}
