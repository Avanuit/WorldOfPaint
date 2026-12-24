// La lata, con las proporciones de una de 400 ml: cuerpo impreso, aro metálico, hombro del color, copa y boquilla.
// Sirve para la mano, el estante y la ficha. Las etiquetas son propias, inspiradas en cada línea real.
import * as THREE from 'three';
import { read } from './read.js';
import { FINISH } from './caps.js';

const R = .0325, V = (...p) => new THREE.Vector2(...p), lathe = (pts, seg = 64) => new THREE.LatheGeometry(pts.map(p => V(p[0] * R, p[1])), seg);
const arc = (cx, cy, rx, ry, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + (b - a) * i / n) * Math.PI / 180; return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]; });
const Y0 = .0065, Y1 = .1525;
const G = {
  base: lathe([[0, .003], [.86, .003], [.9, 0], [.955, .0008], [.975, .003], [.965, .0052], [.985, Y0]]),
  body: lathe([[.985, Y0], [1, Y0 + .0015], [1, .147], [.992, .1498], [.965, Y1]], 96),
  rim: lathe([[.965, Y1], ...arc(.975, .1545, .032, .0021, -80, 90, 8), [.93, .1568], [.915, .1552]]),
  dome: lathe([[.92, .1553], [.915, .1572], ...arc(.60, .1565, .315, .0142, 8, 82, 14), [.62, .1712]]),
  collar: lathe([[.665, .1708], ...arc(.655, .1722, .03, .0014, -60, 120, 8), [.6, .1738], [.56, .1722], [.5, .1722]]),
  cup: lathe([[.56, .1722], [.5, .1728], [.3, .1735], [.14, .1735], [.13, .177], [0, .177]]),
};
{ const p = G.body.attributes.position, u = G.body.attributes.uv; for (let i = 0; i < p.count; i++) u.setY(i, (p.getY(i) - Y0) / (Y1 - Y0)); }
const NY = .1836; export const NOZZLE = new THREE.Vector3(0, NY, R * .37);

// Boquillas: falda + torre con el rebaje para el dedo. Cinco siluetas según la cap real.
function tower(kind) {
  const soft = kind === 'soft', stem = kind === 'stem', b = .1752, k = stem ? .9 : 1, skirt = stem ? .3 : .47;
  const pts = [[skirt * .96, b], [skirt, b + .0006], [skirt, b + .0038], [skirt * .97, b + .0046]].concat(stem ? [] : soft ? [[.43, b + .0052], [.37, b + .0068], [.335, b + .009]] : [[.36, b + .0049]], [[.345 * k, b + .0056], [.315 * k, b + .0132], [.3 * k, b + .014], [.2 * k, b + .0141], [0, b + .0141]]);
  const g = lathe(pts, 40), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = Math.max(0, (y - b - .009) / .005), z = p.getZ(i) / (R * .32), x = p.getX(i) / (R * .32); p.setY(i, y + t * (.0017 * z * z - .0009 - .0004 * x * x + (soft ? .0009 * z : 0))); } g.computeVertexNormals(); return g;
}
const disc = (r, h) => new THREE.CylinderGeometry(r * R, r * R, h, 28).rotateX(Math.PI / 2);
const CAPG = {
  tower: { fat: tower('fat'), soft: tower('soft'), stem: tower('stem') }, dot: disc(.125, .0016), hole: disc(.022, .0004), ring: new THREE.TorusGeometry(R * .125, R * .012, 8, 28),
  slot: new THREE.BoxGeometry(R * .2, R * .11, .0032), slit: new THREE.BoxGeometry(R * .13, R * .016, .0004), tube: new THREE.CylinderGeometry(R * .045, R * .055, .013, 16).rotateX(Math.PI / 2), boost: new THREE.BoxGeometry(R * .62, R * .3, R * .16),
};

// ── Etiquetas ─────────────────────────────────────────────────────────────
const W = 1024, H = 734, F = W * .25, B = W * .75;   // F: centro del frente · B: centro del reverso
const grad = (x, a, b, st) => { const g = x.createLinearGradient(...a, ...b); st.forEach((c, i) => g.addColorStop(i / (st.length - 1), c)); return g; };
function fit(x, t, len, cap, font) { x.font = `${font.replace('$', '200px')}`; const m = x.measureText(t), h = m.actualBoundingBoxAscent; x.scale(len / m.width, cap / h); x.fillText(t, 0, h / 2); }
function vert(x, t, cx, cy, len, cap, font, fill) { x.save(); x.translate(cx, cy); x.rotate(-Math.PI / 2); x.textAlign = 'center'; x.fillStyle = fill; fit(x, t, len, cap, font); x.restore(); }
function rough(x, y, up, fill, seed) { let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; x.fillStyle = fill; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= W; i += 5) x.lineTo(i, y - up * (.35 * Math.sin(i * .031) + .3 * Math.sin(i * .093 + 2) + rnd() * .9)); x.lineTo(W, H); x.fill(); }
const SMALL = ['PELIGRO', 'AEROSOL', 'INFLAMABLE', 'AGITAR 2 MIN', 'PROBAR ANTES', 'USAR AL AIRE', 'LIBRE CON', 'MASCARILLA', 'NO PERFORAR', 'NI QUEMAR'];
function back(x, line, col, ink) {
  x.fillStyle = col; x.globalAlpha = .9; x.fillRect(B - 190, 46, 380, 34); x.globalAlpha = 1; x.fillStyle = ink; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < 34; r++) { let i = B - 188; const y = 100 + r * 14.5; x.globalAlpha = r % 9 === 0 ? .85 : .5; while (i < B + 176) { const w = 6 + rnd() * 30; x.fillRect(i, y, Math.min(w, B + 186 - i), 4.6); i += w + 5; } } x.globalAlpha = 1;
  for (let i = 0; i < 3; i++) { x.save(); x.translate(B - 60 + i * 74, 648); x.rotate(Math.PI / 4); x.fillStyle = '#fff'; x.fillRect(-21, -21, 42, 42); x.lineWidth = 5; x.strokeStyle = '#d3202a'; x.strokeRect(-21, -21, 42, 42); x.rotate(-Math.PI / 4); x.fillStyle = '#111'; x.beginPath(); if (i === 0) { x.moveTo(0, -15); x.quadraticCurveTo(14, 0, 6, 12); x.lineTo(-7, 12); x.quadraticCurveTo(-13, 2, 0, -15); } else if (i === 1) { x.arc(0, -5, 6, 0, 7); x.rect(-9, 3, 18, 9); } else { x.rect(-2.5, -14, 5, 18); x.arc(0, 10, 3, 0, 7); } x.fill(); x.restore(); }
}
export function labelCanvas(line, color, w = W, h = H) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.scale(w / W, h / H); const L = line.can, dark = lum(color.hex) < .1, col = '#' + color.hex, id = line.id, tone = dark && lum(L.body.slice(1)) < .2 ? '#a9adb2' : col, SL = ['#ffffff', '#b9bdc3', '#f1f3f5', '#9aa0a7', '#e6e9ec'];
  x.fillStyle = L.body; x.fillRect(0, 0, W, H); const sm = (t, px, X, Y, f, wt = 600, a = 'left') => { x.fillStyle = f; x.textAlign = a; x.font = `${wt} ${px}px Archivo, Arial`; x.fillText(t, X, Y); };
  const side = f => SMALL.forEach((t, i) => sm(t, 12.5, F + 70, 268 + i * 17, f, i < 1 ? 800 : 500)), code = (Y, f) => { x.strokeStyle = f; x.lineWidth = 2; const t = color.code || 'MIX'; x.font = '600 17px Archivo, Arial'; const q = x.measureText(t).width; x.beginPath(); x.roundRect(F + 70, Y, q + 20, 27, 13); x.stroke(); sm(t, 17, F + 80, Y + 19, f); };
  if (id === 'black' || id === 'gold' || id === 'metal') {
    const ink = id === 'gold' ? L.text : grad(x, [F - 50, 0], [F + 50, 0], SL), t2 = id === 'gold' ? '#fff3da' : tone;
    vert(x, line.label, F, 374, id === 'metal' ? 560 : 530, id === 'metal' ? 84 : 104, '400 $ "Archivo Black", Arial Black, sans-serif', ink);
    vert(x, 'PINTURA PARA GRAFFITI · 400 ML', F - 80, 330, 300, 13, '700 $ Archivo, Arial', id === 'gold' ? L.text : t2); vert(x, line.maker.toUpperCase(), F - 80, 574, 118, 15, '400 $ "Archivo Black", Arial Black, sans-serif', id === 'gold' ? L.text : '#eceef0');
    side(t2); code(456, t2); vert(x, color.name.toUpperCase().slice(0, 22), F + 82, 585, Math.min(180, color.name.length * 11), 12, '700 $ Archivo, Arial', t2);
  } else if (id === 'mtn') {
    x.save(); x.translate(F, 300); x.textAlign = 'center'; x.fillStyle = grad(x, [0, -90], [0, 90], ['#2a2d31', '#777c82', '#2b2e32', '#5d6268']); fit(x, '94', 188, 142, '700 $ "Stardos Stencil", Impact, sans-serif'); x.restore();
    const n = color.name.toUpperCase().slice(0, 22), ink = lum(color.hex) > .72 ? '#55595e' : col; x.save(); x.translate(F, 424); x.textAlign = 'center'; x.fillStyle = ink; fit(x, n, Math.min(210, n.length * 17), 21, 'italic 700 $ "Archivo Narrow", "Arial Narrow", Arial'); x.restore(); sm(color.code, 18, F, 462, ink, 600, 'center');
    ['SPRAY', 'BAJA PRESIÓN', 'COLOR MATE'].forEach((t, i) => sm(t, 12.5, F - 112, 84 + i * 16, '#3a3d41', i ? 500 : 800)); sm('MTN', 26, F + 106, 96, '#2b2e32', 800, 'right'); rough(x, 684, 13, '#b4b8bc', 77);
  } else {
    vert(x, 'HARDCORE', F, 366, 520, 92, '400 $ "Permanent Marker", Impact, sans-serif', grad(x, [F - 60, 0], [F + 60, 0], ['#8e9398', '#dfe2e5', '#a9aeb3', '#f0f2f4', '#8b9096']));
    x.save(); x.globalCompositeOperation = 'source-atop'; let s = 31; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; x.fillStyle = L.body; for (let i = 0; i < 260; i++) { x.globalAlpha = .5 + rnd() * .5; x.fillRect(F - 62 + rnd() * 124, 90 + rnd() * 540, 1 + rnd() * 2.2, 5 + rnd() * 34); } x.restore();
    ['SPRAY', 'ALTA PRESIÓN', 'COLOR BRILLANTE'].forEach((t, i) => sm(t, 12.5, F - 124, 84 + i * 16, '#d3d6d9', i ? 500 : 800)); sm('MTN', 26, F + 112, 96, '#eceef0', 800, 'right'); vert(x, color.name.toUpperCase().slice(0, 22), F + 92, 500, Math.min(230, color.name.length * 13), 14, '700 $ Archivo, Arial', tone); rough(x, 690, 15, '#b9bdc1', 41);
  }
  back(x, line, tone, id === 'gold' ? '#2a1f0d' : id === 'mtn' ? '#4a4d51' : '#c9ccd0'); return c;
}
export const lum = h => { const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255); return .2126 * r + .7152 * g + .0722 * b; };
export const fontsReady = () => Promise.race([Promise.all(['400 40px "Archivo Black"', '700 40px "Stardos Stencil"', '400 40px "Permanent Marker"', '700 40px "Archivo Narrow"', '600 40px Archivo'].map(f => document.fonts.load(f, 'ABC94'))), new Promise(r => setTimeout(r, 3500))]).catch(() => {});

export function makeCan(q = 1) {
  const g = new THREE.Group(), M = o => new THREE.MeshPhysicalMaterial({ envMapIntensity: 1.1, ...o }), tex = new THREE.CanvasTexture(document.createElement('canvas')); tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = true; tex.anisotropy = 8; tex.wrapS = THREE.RepeatWrapping; tex.offset.x = .25;
  const m = { body: M({ map: tex, clearcoat: .35, clearcoatRoughness: .16 }), metal: M({ color: 0xd3d6da, roughness: .24, metalness: 1 }), dome: M({ roughness: .3, clearcoat: .6, clearcoatRoughness: .12 }), cup: M({ color: 0x1a1a1c, roughness: .4 }), cap: M({ roughness: .42 }), dot: M({ roughness: .4 }), hole: M({ color: 0x050505, roughness: .9 }) }, add = (geo, mat, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(0, y, z); g.add(o); return o; };
  add(G.base, m.metal); add(G.body, m.body); add(G.rim, m.metal); add(G.dome, m.dome); add(G.collar, m.metal); add(G.cup, m.cup);
  const tw = add(CAPG.tower.fat, m.cap), dot = add(CAPG.dot, m.dot, NY, R * .335), ring = add(CAPG.ring, m.cap, NY, R * .352), hole = add(CAPG.hole, m.hole, NY, R * .362), slot = add(CAPG.slot, m.dot, NY, R * .36), slit = add(CAPG.slit, m.hole, NY, R * .412), tube = add(CAPG.tube, m.dot, NY, R * .5), boost = add(CAPG.boost, m.cap, NY + .001, R * .3); let last = '';
  g.userData.set = (line, color, cap) => {
    const k = line.id + color.hex + color.code + color.name + (color.fx || ''); if (k !== last) { last = k; tex.image = labelCanvas(line, color, W * q, H * q); if (!g.userData.sized) { g.userData.sized = true; tex.dispose(); } tex.needsUpdate = true; }
    const f = FINISH[color.fx || ''], met = color.fx === 'chrome' || color.fx === 'metal'; m.dome.color.set('#' + color.hex); m.dome.metalness = met ? .92 : 0; m.dome.roughness = color.fx === 'chrome' ? .14 : met ? .32 : .3; m.dome.emissive.set(f.n ? '#' + color.hex : '#000').multiplyScalar(.3); m.body.metalness = line.can.m; m.body.roughness = line.can.r;
    // la universal de fábrica viene en el color de cada línea
    const own = cap.id === 'stock' && line.can.cap; m.cap.color.set(own || cap.body); m.cap.metalness = own && line.id === 'gold' ? .55 : 0; m.dot.color.set(own ? '#' + color.hex : cap.dot); m.cup.color.set(own && line.id === 'gold' ? line.can.cap : own && line.id !== 'black' ? '#b9bdc1' : '#1a1a1c');
    tw.geometry = CAPG.tower[cap.shape] || CAPG.tower.fat; const s = cap.shape; dot.visible = ring.visible = s !== 'flat' && s !== 'booster' && s !== 'needle'; hole.visible = dot.visible; slot.visible = s === 'flat'; slit.visible = s === 'flat' || s === 'booster'; slit.scale.set(s === 'booster' ? 4 : 1, s === 'booster' ? 1.6 : 1, 1); tube.visible = s === 'needle'; boost.visible = s === 'booster'; slot.rotation.z = 0;
  };
  const mov = [tw, dot, ring, hole, slot, slit, tube, boost].map(o => [o, o.position.y]); g.userData.press = v => { for (const [o, y] of mov) o.position.y = y - v * .0016; };   // la cap se hunde al apretar
  g.userData.refresh = () => { last = ''; }; return g;
}

// Fotografía latas en miniatura: mesa de estudio con dos ventanas de luz, como las fotos de producto.
export class CanStudio {
  constructor(renderer) {
    this.r = renderer; this.w = 160; this.h = 400; this.rt = new THREE.WebGLRenderTarget(this.w, this.h, { samples: 4, type: THREE.HalfFloatType }); this.s = new THREE.Scene(); this.c = new THREE.PerspectiveCamera(15.2, this.w / this.h, .05, 5); this.c.position.set(0, .125, .8); this.c.lookAt(0, .0945, 0);
    const e = new THREE.Scene(), box = (w, h, x, y, z, i) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(i), side: THREE.DoubleSide })); o.position.set(x, y, z); o.lookAt(0, 0, 0); e.add(o); }; e.background = new THREE.Color(.045, .047, .052); box(1.5, 5, -3, .4, 1.9, 7.5); box(.7, 5, 3.3, .3, .9, 6); box(4, 2, 0, 4, 1, 2.6); box(.5, 4, -2.4, 0, -2.6, 5); box(8, 8, 0, -4, 0, .1); box(3, 3, 0, 0, 5, .55);
    const pm = new THREE.PMREMGenerator(renderer); this.s.environment = pm.fromScene(e, .02).texture; pm.dispose(); const k = new THREE.DirectionalLight(0xffffff, 1.15); k.position.set(-1, 1.5, 1.7); this.s.add(k);
    this.can = makeCan(.5); this.can.rotation.y = -.06; this.s.add(this.can); this.cache = new Map(); this.q = [];
  }
  clear() { this.cache.clear(); this.can.userData.refresh(); }
  // devuelve un canvas que se rellena cuando toca. Mientras se pinta, las fotos esperan
  shot(line, color, cap, canvas) { this.q.push([line, color, cap, canvas]); if (!this.run) { this.run = true; requestAnimationFrame(() => this.pump()); } }
  // las repetidas salen al momento; las nuevas, de una en una y sin amontonarlas en la gráfica
  get full() { return this.hold?.() || (this.fly || 0) > 1; }
  pump() { const t = performance.now(); while (this.q.length && !this.full && performance.now() - t < 4) this.draw(...this.q.shift()); if (this.q.length) requestAnimationFrame(() => this.pump()); else this.run = false; }
  draw(line, color, cap, cv) {
    if (!cv.isConnected && cv.parentNode === null) return; const key = line.id + color.code + color.hex + color.name + (color.fx || '') + cap.id;
    this.give(this.cache, key, cv, this.w, this.h, 900, () => { this.can.userData.set(line, color, cap); return this.grab(this.rt, this.w, this.h, this.c); });
  }
  // pone la foto en su lienzo en cuanto está; si llegan desordenadas, manda la última que se pidió
  give(cache, key, cv, w, h, max, shoot) {
    const n = cv._n = (cv._n || 0) + 1, put = im => { if (n < (cv._s || 0)) return; cv._s = n; cv.width = w; cv.height = h; cv.getContext('2d').putImageData(im, 0, 0); }, had = cache.get(key); if (had) return had instanceof ImageData ? put(had) : had.then(put, () => {});
    const p = shoot(); cache.set(key, p); if (cache.size > max) cache.delete(cache.keys().next().value); p.then(im => { if (cache.get(key) === p) cache.set(key, im); put(im); }, () => { if (cache.get(key) === p) cache.delete(key); });
  }
  // la foto se revela en la gráfica (brillo, sRGB y un grano mínimo contra las bandas) y se recoge después, sin esperarla
  grab(rt, w, h, cam) {
    const r = this.r, tm = r.toneMapping, ac = r.autoClear, D = this.dev ||= this.darkroom(), k = w + 'x' + h, out = D.out.get(k) || D.out.set(k, new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })).get(k);
    r.toneMapping = THREE.NoToneMapping; r.autoClear = true; r.setRenderTarget(rt); r.setClearColor(0, 0); r.render(this.s, cam); D.u.t.value = rt.texture; D.u.s.value = Math.random() * 90; D.u.h.value = h; r.setRenderTarget(out); r.render(D.scene, D.cam); r.setRenderTarget(null); r.toneMapping = tm; r.autoClear = ac;
    this.fly = (this.fly || 0) + 1; return read(r, out, [[0, 0, w, h]]).finally(() => { this.fly--; }).then(q => { const im = new ImageData(w, h); im.data.set(q[0][0]); return im; });
  }
  // primera foto de todas, con todo lo que puede salir en la mesa: se hace durante la carga y no se guarda
  warm(extra, rt = this.rt, cam = this.c) { if (extra) this.s.add(extra); try { this.grab(rt, rt.width, rt.height, cam).catch(() => {}); } finally { if (extra) this.s.remove(extra); } }
  darkroom() {
    const u = { t: { value: null }, s: { value: 0 }, h: { value: 1 } }, m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'in vec3 position;void main(){gl_Position=vec4(position,1.);}',
      fragmentShader: 'precision highp float;uniform sampler2D t;uniform float s,h;out vec4 o;float r(vec2 p){vec3 k=fract(vec3(p.xyx)*.1031);k+=dot(k,k.yzx+33.33);return fract((k.x+k.y)*k.z);}void main(){ivec2 p=ivec2(gl_FragCoord.xy);p.y=int(h)-1-p.y;vec4 c=texelFetch(t,p,0);if(c.a<=0.){o=vec4(0.);return;}vec3 v=c.rgb/c.a;v=mix(v,.7+.3*(1.-exp((.7-v)/.3)),step(vec3(.7),v));v=max(v,vec3(0.));v=mix(v*12.92,1.055*pow(v,vec3(1./2.4))-.055,step(vec3(.0031308),v));vec2 g=gl_FragCoord.xy+s;o=vec4(v+(vec3(r(g),r(g+17.),r(g+41.))-.5)/255.,min(c.a,1.));}' })); m.frustumCulled = false; const scene = new THREE.Scene(); scene.add(m); return { u, scene, cam: new THREE.Camera(), out: new Map() };
  }
}
