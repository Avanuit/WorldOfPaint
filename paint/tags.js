// Tag mode: todo lo que raya sin ser una lata. Cada herramienta se comporta como una cap más para el resto del juego,
// pero toca el muro: no hay distancia ni flare, sino ancho de punta, tinta que chorrea y arrastre seco al correr.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// nib → k: textura (0 tinta, 1 cera, 2 tiza, 3 cerdas, 4 rodillo, 5 rayón) · soft: cuánto cede la punta al apretar
//   fast: sequedad al correr entre v0 y v1 (m/s) · dry: sequedad de base · use: lo que se gasta por metro · drip: chorreos por segundo
//   dw, dl: grosor y largo de los chorreos · reach: lo que alarga el brazo · rough: brillo de la tinta seca
const tool = (id, name, mm, group, note, nib, o = {}) => { const w = mm / 1000; return { id, name, note, mm, group, a: w, n: w, b: w, fl: w, hard: 14, grain: 0, spat: 0, tau: 6, flare: 0, drip: 1, ring: 0, core: 0, r: .013, shape: 'fat', body: '#ddd', dot: '#222', nib: { k: 0, soft: .3, fast: .5, v0: 1.1, v1: 3.2, dry: 0, use: 0, drip: 0, dw: 1, dl: 1, reach: .3, rough: .42, ...nib }, ...o }; };
export const TOOLS = [
  tool('bala', 'Marcador bala', 6, 'Marcadores', 'Punta redonda. Firmas rápidas.', { fast: .35, v0: 1.6, drip: .15 }, { r: .012, body: '#e9ebee' }),
  tool('bisel', 'Marcador biselado', 15, 'Marcadores', 'El clásico: gruesos y finos.', { fast: .55, drip: .5, dw: .9 }, { flat: .3, angle: 45, r: .013, body: '#c9ced4' }),
  tool('ancho', 'Marcador ancho', 30, 'Marcadores', 'Letras de caja y calligraffiti.', { fast: .72, v0: .8, v1: 2.8, drip: .7, dw: .9 }, { flat: .17, angle: 45, r: .0135, body: '#23252a' }),
  tool('jumbo', 'Marcador jumbo', 60, 'Marcadores', 'Seis centímetros. Se seca si corres.', { fast: .85, v0: .55, v1: 2.4, dry: .06, drip: .9 }, { flat: .1, angle: 45, r: .014, body: '#e4c21f' }),
  tool('mop', 'Mop', 18, 'Mops y squeezers', 'Fieltro empapado: línea llena y chorreada.', { soft: .55, fast: .3, v0: 1.8, v1: 4, drip: 3.4, dw: 1.35, dl: 2.1, rough: .3 }, { r: .0135, body: '#17181b' }),
  tool('mopx', 'Mop gordo', 27, 'Mops y squeezers', 'El que más chorrea. Tags enormes.', { soft: .6, fast: .32, v0: 1.7, v1: 4, drip: 5.2, dw: 1.7, dl: 2.6, rough: .28 }, { r: .015, body: '#f3f4f6' }),
  tool('squeezer', 'Squeezer', 21, 'Mops y squeezers', 'Botella blanda: aprieta y suelta tinta.', { soft: .8, fast: .45, v0: 1.3, v1: 3.4, drip: 2.4, dw: 1.6, dl: 2.3, sq: 1.8, rough: .3 }, { r: .0155, body: '#101114' }),
  tool('dripstick', 'Dripstick', 10, 'Mops y squeezers', 'Bola de metal. Línea fina que no para de chorrear.', { soft: .25, fast: .15, v0: 2.4, v1: 5, drip: 6, dw: 1.2, dl: 2.8, sq: 1.4, rough: .26 }, { r: .0125, body: '#b9c0c8' }),
  tool('barra', 'Barra sólida', 14, 'Secos', 'Pintura sólida: agarra el grano del muro.', { k: 1, soft: .3, fast: .3, v0: .8, v1: 2.6, dry: .1, rough: .8 }, { r: .0135, body: '#f0eee8' }),
  tool('tiza', 'Tiza', 16, 'Secos', 'Polvo y grano. Bocetos y firmas de tren.', { k: 2, soft: .15, fast: .25, v0: .8, v1: 2.6, rough: .97 }, { r: .013, body: '#ffffff' }),
  tool('rayador', 'Rayador', 3.2, 'Secos', 'Punta de acero. Raya vidrio, lata y pintura.', { k: 5, soft: .1, fast: 0, rough: .86, ink: [.80, .82, .83] }, { r: .0118, body: '#3a3e45' }),
  tool('brocha', 'Brocha', 50, 'Grandes', 'Cerdas marcadas y puntas secas.', { k: 3, soft: .4, fast: .6, v0: .6, v1: 2.2, dry: .18, use: .09, drip: 1.1, dw: 1.2, dl: 1.3, reach: .38, rough: .55 }, { flat: .2, angle: 20, r: .0125, body: '#b98a55' }),
  tool('rodillo', 'Rodillo', 230, 'Grandes', 'Palo largo: letras de azotea.', { k: 4, soft: .02, fast: .3, v0: .8, v1: 2.4, use: .10, drip: .5, dw: 1.3, dl: 1.4, reach: 1.05, rough: .72 }, { flat: .1, angle: 0, r: .014, body: '#d8322b' }),
  // el extintor no toca: es una nube enorme que llega de lejos
  { id: 'extintor', name: 'Extintor', mm: 0, group: 'Grandes', note: 'Un chorro de medio metro. Desde lejos y rápido.', jet: true, a: .09, n: .20, b: .56, fl: .5, hard: 3.3, grain: .34, spat: 1.8, tau: 11, flare: .35, drip: 6, dw: 2.2, dl: 3.2, ring: 0, core: 0, r: .014, shape: 'fat', body: '#c3161c', dot: '#111' },
];
export const TSLOTS = ['bala', 'bisel', 'ancho', 'mop', 'mopx', 'squeezer', 'dripstick', 'extintor'];

// ── Modelos ───────────────────────────────────────────────────────────────
// herr.glb trae cada herramienta en dos nodos: el cuerpo y, si es plana, la cabeza que gira. Y va hacia el muro, Z arriba.
const TIP = { bala: 48.4, bisel: 51, ancho: 56, jumbo: 65, mop: 58, mopx: 63, squeezer: 52.6, dripstick: 53, barra: 38, tiza: 35.5, rayador: 58, brocha: 90, rodillo: 221.5, extintor: 154 };
let lib = null, wait = null; export const loadTools = base => wait ||= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(new URL('assets/herr.glb', base).href).then(g => (lib = g.scene)).catch(e => { wait = null; throw e; });
// texturas pequeñas hechas aquí: fibras de fieltro y veta de madera
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
function relief(N, n, len, k) {   // alturas a base de fibras sueltas → mapa de normales que se repite
  const H = new Float32Array(N * N); for (let i = 0; i < n; i++) { let x = Math.random() * N, y = Math.random() * N, a = Math.random() * 6.28; const h = Math.random(); for (let s = 0; s < len; s++) { H[(y & N - 1) * N + (x & N - 1)] += h * Math.sin(s / len * 3.14); x += Math.cos(a) + N; y += Math.sin(a) + N; x %= N; y %= N; a += (Math.random() - .5) * .5; } }
  const [c, x] = canvas(N, N), im = x.createImageData(N, N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const g = (a, b) => H[(b & N - 1) * N + (a & N - 1)], dx = (g(i - 1, j) - g(i + 1, j)) * k, dy = (g(i, j - 1) - g(i, j + 1)) * k, l = Math.hypot(dx, dy, 1), o = (j * N + i) * 4; im.data.set([127.5 + dx / l * 127, 127.5 + dy / l * 127, 127.5 + 127 / l, 255], o); } x.putImageData(im, 0, 0); return c;
}
function grain() { const [c, x] = canvas(256, 256); x.fillStyle = '#c08a52'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 420; i++) { const y = Math.random() * 256; x.strokeStyle = `rgba(${80 + Math.random() * 50 | 0},${44 + Math.random() * 30 | 0},18,${.04 + Math.random() * .13})`; x.lineWidth = .5 + Math.random() * 1.6; x.beginPath(); x.moveTo(y, 0); x.bezierCurveTo(y + 6, 90, y - 6, 170, y, 256); x.stroke(); } return c; }
const rep = (c, k, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(k, k); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };

// Etiqueta impresa alrededor del cuerpo. Arriba del lienzo está la punta; el texto corre a lo largo.
const dark = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return r * .3 + g * .6 + b * .1 < 130; };
function rombo(x, X, Y, s, k) { x.save(); x.translate(X, Y); x.rotate(Math.PI / 4); x.fillStyle = '#fff'; x.fillRect(-s, -s, s * 2, s * 2); x.lineWidth = s * .28; x.strokeStyle = '#d3202a'; x.strokeRect(-s, -s, s * 2, s * 2); x.rotate(-Math.PI / 4 - Math.PI / 2); x.fillStyle = '#111'; x.beginPath(); if (k) { x.moveTo(0, -s * .72); x.quadraticCurveTo(s * .7, 0, s * .3, s * .6); x.lineTo(-s * .35, s * .6); x.quadraticCurveTo(-s * .65, s * .1, 0, -s * .72); } else { x.rect(-s * .12, -s * .7, s * .24, s * .85); x.arc(0, s * .48, s * .16, 0, 7); } x.fill(); x.restore(); }
function label(t, hex, clear) {
  const W = 1024, H = 1280, [c, x] = canvas(W, H), k = clear ? '#0c0d0f' : dark(t.body) ? '#f2f3f4' : '#14161a', ink = '#' + hex, name = t.name.replace('Marcador ', '').toUpperCase(), txt = (s, X, Y, px, f = k, font = 'Archivo, Arial', w = 700, max) => { x.fillStyle = f; x.font = `${w} ${px}px ${font}`; x.fillText(s, X, Y, max); };
  x.translate(W, 0); x.scale(-1, 1); if (!clear) { x.fillStyle = t.body; x.fillRect(0, 0, W, H); const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0000'); g.addColorStop(1, '#0002'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  const own = clear ? k : ink; if (!clear) { x.fillStyle = ink; x.fillRect(0, 150, W, 120); x.fillStyle = k; x.fillRect(0, 142, W, 5); x.fillRect(0, 273, W, 5); }
  for (let i = 0; i < 2; i++) { x.save(); x.translate(W * (.29 + i * .5), clear ? 90 : 310); x.rotate(Math.PI / 2); x.textBaseline = 'alphabetic';   // dos caras iguales: siempre hay una a la vista
    txt(name, 0, 44, 150, k, '"Archivo Black", Arial Black', 400, clear ? 1000 : 720); txt(t.mm + ' mm', 0, 104, 46, own === k ? k : dark(ink) === dark(t.body) ? k : ink, '"Archivo Black", Arial Black', 400); txt('PINTURA PERMANENTE · AGITAR ANTES DE USAR', 190, 100, 22, k, undefined, 600, 520); txt('WORLD OF PAINT', 0, -96, 34, k, undefined, 800); x.globalAlpha = .55; for (let r = 0; r < 5; r++) { let X = 380; while (X < 760) { const w = 10 + ((X * 7 + r * 31) % 38); x.fillStyle = k; x.fillRect(X, -128 + r * 13, w, 5); X += w + 8; } } x.globalAlpha = 1; x.restore();
    if (!clear) { const X = W * (.29 + i * .5); rombo(x, X - 92, 1142, 32, 1); rombo(x, X + 4, 1142, 32, 0); x.fillStyle = '#fff'; x.fillRect(X + 66, 1074, 84, 150); x.fillStyle = '#111'; for (let b = 0; b < 26; b++) x.fillRect(X + 72, 1082 + b * 5.2, 72, 1 + (b * 7 % 4)); } }
  // roce de bolsillo
  if (!clear) for (let i = 0; i < 90; i++) { x.strokeStyle = `rgba(${dark(t.body) ? '190,194,198' : '70,72,76'},${Math.random() * .16})`; x.lineWidth = .6 + Math.random() * 1.6; const X = Math.random() * W, Y = Math.random() ** .7 * H; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + (Math.random() - .5) * 60, Y + (Math.random() - .5) * 90); x.stroke(); }
  const q = new THREE.CanvasTexture(c); q.flipY = false; q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 8; q.wrapS = THREE.RepeatWrapping; return q;
}
let hair = null, dot = null;
// una malla por material, para compilarlos todos antes de que haga falta verlos
function samples(m) { const R = new THREE.Group(), had = new Set(); if (!dot) { dot = new THREE.CanvasTexture(canvas(1, 1)[0]); dot.colorSpace = THREE.SRGBColorSpace; } for (const k of ['label', 'printed']) if (!m[k].map) { m[k].map = dot.clone(); m[k].needsUpdate = true; } lib.traverse(o => { const k = o.isMesh && o.material.name; if (!k || had.has(k) || !m[k]) return; had.add(k); R.add(new THREE.Mesh(o.geometry, m[k])); }); return R; }
export function makeTool() {
  const g = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), M = o => new THREE.MeshPhysicalMaterial({ envMapIntensity: 1.1, vertexColors: true, ...o }); g.add(body); body.add(head); const U = 64, [fel, nap] = hair ||= [relief(256, 5200, 26, .55), relief(256, 2600, 60, .8)];
  const m = { label: M({ roughness: .36, clearcoat: .45, clearcoatRoughness: .22 }), printed: M({ roughness: .5, transparent: true, depthWrite: false }), dark: M({ color: 0x17181b, roughness: .44 }), white: M({ color: 0xe9ebec, roughness: .42 }), clear: M({ color: 0xeaf0f3, roughness: .16, transparent: true, opacity: .24, clearcoat: 1, clearcoatRoughness: .08, depthWrite: false }), ink: M({ roughness: .34 }), felt: M({ roughness: .96, normalMap: rep(fel, U * 2) }), wet: M({ roughness: .38, clearcoat: .55, clearcoatRoughness: .3, normalMap: rep(fel, U * 1.6) }), metal: M({ color: 0xc3c7cc, roughness: .32, metalness: 1 }), chrome: M({ color: 0xf0f2f4, roughness: .13, metalness: 1 }), brass: M({ color: 0xc9a253, roughness: .3, metalness: 1 }), wax: M({ roughness: .55, clearcoat: .2, clearcoatRoughness: .5 }), chalk: M({ roughness: 1, normalMap: rep(fel, U) }), wood: M({ map: rep(grain(), U * .35, true), roughness: .5, clearcoat: .35, clearcoatRoughness: .3 }), bristle: M({ roughness: .75 }), wool: M({ roughness: 1, normalMap: rep(nap, U * 1.1), sheen: .6, sheenRoughness: .8 }), rubber: M({ color: 0x1a1b1e, roughness: .6 }), red: M({ color: 0xb3161b, roughness: .38, clearcoat: .3 }) };
  m.printed.map = null; let id = '', hex = ''; const c = new THREE.Color(), tip = new THREE.Vector3(0, .05, 0); g.userData = { tip, mats: Object.values(m), ready: false, samples: () => samples(m) };
  g.userData.set = (t, h) => {
    if (!lib) return false; if (t.id !== id) { id = t.id; hex = ''; for (const q of [...body.children]) if (q !== head) body.remove(q); head.clear(); const push = t.id === 'rodillo' ? .35 : 0;
      for (const [part, to] of [['fix', body], ['head', head]]) { const s = lib.getObjectByName(`${id}_${part}`); if (!s) continue; const o = s.clone(); o.traverse(n => { if (n.isMesh) { const k = n.material.name; n.material = m[k]; n.renderOrder = k === 'printed' ? 3 : k === 'clear' ? 2 : 0; } }); to.add(o); }
      body.position.y = push; tip.set(0, TIP[id] / 1000 + push, 0); m.red.color.set(id === 'rodillo' ? t.body : '#b3161b'); g.userData.ready = true; }
    if (h !== hex) { hex = h; c.set('#' + h); if (t.mm) { const cl = /^mop|drip/.test(id), k = cl ? 'printed' : 'label'; m[k].map?.dispose(); m[k].map = label(t, h, cl); m[k].needsUpdate = true; } for (const k of ['ink', 'felt', 'wet', 'wax', 'chalk', 'wool']) m[k].color.copy(c); m.felt.color.multiplyScalar(.86); m.bristle.color.set('#8d7a55').lerp(c, .55); }
    return true;
  };
  g.userData.refresh = () => { hex = ''; }; g.userData.turn = a => { head.rotation.y = -a; }; return g;
}
// miniaturas: la herramienta de verdad, en la mesa de luz de las latas
export class ToolShots {
  constructor(studio) { this.st = studio; this.g = makeTool(); this.cam = new THREE.PerspectiveCamera(18, 1, .05, 5); this.rt = new THREE.WebGLRenderTarget(192, 192, { samples: 4, type: THREE.HalfFloatType }); this.q = []; this.cache = new Map(); }
  shot(t, hex, cv) { this.q.push([t, hex, cv]); if (!this.run) { this.run = true; this.warm().then(() => requestAnimationFrame(() => this.pump()), () => { this.run = false; }); } }
  // los materiales se compilan en segundo plano: nada se congela al sacar el celular
  warm() { return this.wz ||= (async () => { await wait; const s = this.st, r = s.r, R = this.g.userData.samples(); s.s.add(R); r.setRenderTarget(this.rt); const p = r.compileAsync(s.s, this.cam); r.setRenderTarget(null); s.s.remove(R); await p; R.position.copy(new THREE.Vector3(0, .1, 0)); R.scale.setScalar(1e-3); this.cam.position.set(0, .1, .8); this.cam.lookAt(0, .1, 0); s.warm(R, this.rt, this.cam); })().catch(e => { this.wz = null; throw e; }); }
  pump() { const e = performance.now(); while (this.q.length && !this.st.full && performance.now() - e < 4) this.draw(...this.q.shift()); if (this.q.length) requestAnimationFrame(() => this.pump()); else this.run = false; }
  draw(t, hex, cv) {
    this.st.give(this.cache, t.id + hex, cv, 192, 192, 160, () => { if (!this.g.userData.set(t, hex)) return Promise.reject(); const s = this.st, G = this.g, L = { rodillo: .30, extintor: .27, brocha: .20, jumbo: .145, tiza: .10, barra: .105 }[t.id] || .13, y = { rodillo: .135, extintor: .045, brocha: .012 }[t.id] ?? TIP[t.id] / 1000 - L * .43; G.children[0].position.y = 0; G.rotation.set(.32, -.45, 0); G.position.set(0, 0, 0); const R = new THREE.Group(); R.add(G); R.rotation.z = t.id === 'rodillo' ? 0 : .62; s.s.add(R); s.can.visible = false; const d = L / 2 / Math.tan(9 * Math.PI / 180) * 1.02, o = new THREE.Vector3(0, y, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), R.rotation.z); this.cam.position.set(o.x, o.y + .03, d); this.cam.lookAt(o); const p = s.grab(this.rt, 192, 192, this.cam); s.s.remove(R); s.can.visible = true; return p; });
  }
}
