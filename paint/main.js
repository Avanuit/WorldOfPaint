import * as THREE from 'three';
import { World } from './world.js';
import { SCENES } from './scenes.js';
import { Sprayer } from './spray.js';
import { Post } from './post.js';
import { sound } from './audio.js';
import { makeCan, CanStudio, NOZZLE, fontsReady } from './can.js';
import { Lab } from './lab.js';
import { settle } from './read.js';
import { CAPS, SLOTS, LINES, FINISH } from './caps.js';
import { UI, isBlack, blackOf } from './ui.js';
import { Chart, PLANE } from './atlas.js';
import { Lens } from './project.js';
import * as store from './store.js';
import { Hand } from './hand.js?v=2';
import { Cut } from './cut.js';
import { TOOLS, TSLOTS, loadTools, makeTool, ToolShots } from './tags.js';

const $ = s => document.querySelector(s), clamp = THREE.MathUtils.clamp, touch = matchMedia('(pointer: coarse)').matches, canvas = $('#stage');
const prefs = Object.assign({ scene: 'metro', cap: 'nyfat', line: 'black', color: null, quality: 'auto', fov: 62, canOn: true, mute: false, vol: { all: .8, fx: .8, amb: .4 }, view: 'hand', sens: 1, invY: false, guide: true, stOp: 1, slots: SLOTS }, JSON.parse(localStorage.getItem('wop:prefs') || '{}'));
const savePrefs = () => localStorage.setItem('wop:prefs', JSON.stringify({ ...prefs, spray: { ...sp.p, dist: view() === 'hand' ? fixD : sp.p.dist, erase: false } }));

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
const camera = new THREE.PerspectiveCamera(prefs.fov, 1, .04, 520), post = new Post(renderer), world = new World(renderer, touch ? { maxTex: 4096, ppm: 240 } : {}), sp = new Sprayer(renderer, { budget: touch ? 90e6 : 420e6 });
Object.assign(sp.p, prefs.spray || {}); if (!Array.isArray(prefs.slots) || prefs.slots.length !== 8 || prefs.slots.some(s => !CAPS.find(c => c.id === s))) prefs.slots = [...SLOTS]; if (!Array.isArray(prefs.tslots) || prefs.tslots.length !== 8 || prefs.tslots.some(s => !TOOLS.find(c => c.id === s))) prefs.tslots = [...TSLOTS]; prefs.angs ||= {}; sound.volume(prefs.vol); sound.mute(prefs.mute);
const can = makeCan(), rig = new Hand(can, import.meta.url), ray = new THREE.Raycaster(); ray.firstHitOnly = true; ray.far = 40; sp.world = world; sp.onfull = () => ui.toast('Guardando todo lo pintado: dale un segundo y sigue');

// ── Calidad ───────────────────────────────────────────────────────────────
const Q = { ultra: { pr: 2, msaa: 4, ao: 1, dof: 1, bloom: 1, motion: 1 }, alta: { pr: 1.5, msaa: 4, ao: 1, dof: 1, bloom: 1, motion: 0 }, media: { pr: 1, msaa: 4, ao: 1, dof: 0, bloom: 1, motion: 0 }, baja: { pr: .8, msaa: 0, ao: 0, dof: 0, bloom: 0, motion: 0 } }, ORDER = ['baja', 'media', 'alta', 'ultra'];
let level = touch ? 'media' : 'alta', ms = 12, slow = 0, fast = 0, fxOver = prefs.fx || {};
function applyQ() { const q = Q[prefs.quality === 'auto' ? level : prefs.quality]; for (const k of ['ao', 'dof', 'bloom', 'motion']) post.on[k] = fxOver[k] ?? !!q[k]; post.on.grain = fxOver.grain ?? true; post.on.msaa = q.msaa; post.scale = 1; resize(); }
function resize() { const w = innerWidth, h = innerHeight, q = Q[prefs.quality === 'auto' ? level : prefs.quality], pr = q.pr < 1 ? q.pr : Math.min(q.pr, Math.max(1, devicePixelRatio)); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? Math.min(82, prefs.fov * 1.2) : prefs.fov; camera.updateProjectionMatrix(); post.size(w, h, pr); }
// si el equipo no llega a 50 fps, baja un escalón; si va sobrado, sube resolución
function govern(dt) { if (dt > .12 || document.hidden || ui.phone?.cam.on) return; ms += (dt * 1000 - ms) * .04; if (prefs.quality !== 'auto') return; if (ms > 21) { slow += dt; if (slow > 1.4) { slow = 0; ms = 14; if (post.scale > .72) post.scale -= .14; else { const i = ORDER.indexOf(level); if (i > 0) { level = ORDER[i - 1]; applyQ(); } } } } else slow = Math.max(0, slow - dt * 2); }

// ── Cámara a pie ──────────────────────────────────────────────────────────
const me = { p: new THREE.Vector3(), yaw: 0, pitch: 0, v: new THREE.Vector3(), y: 1.6, goal: null, bob: 0 }, keys = {};
function place(s) { me.out = null; me.p.set(...s.pos); world.floor?.seal(s.pos[0], s.pos[2], BODY, inside); const o = world.floor?.near(s.pos[0], s.pos[2], BODY, inside); if (o) { me.p.x = o[0]; me.p.z = o[1]; } me.y = s.pos[1]; const d = new THREE.Vector3(...s.look).sub(me.p); me.yaw = Math.atan2(-d.x, -d.z); me.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); me.v.set(0, 0, 0); me.goal = null; }
const bump = new THREE.Raycaster(), bd = new THREE.Vector3(); bump.firstHitOnly = true;
// no se atraviesan paredes ni muebles
const blocked = (dx, dz) => { const l = Math.hypot(dx, dz); if (l < 1e-5) return false; bd.set(dx / l, 0, dz / l); bump.far = .3 + l; for (const y of [me.p.y, me.p.y - .45, me.p.y < 2.4 ? Math.min(.62, me.p.y) : me.p.y]) { bump.ray.origin.set(me.p.x, y, me.p.z); bump.ray.direction.copy(bd); if (bump.intersectObjects(world.hard, false).length) return true; } return false; };
const BODY = .27, inside = (x, z) => world.cfg.walk.some(r => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]);
// con plano de choque se mira la distancia a lo más cercano; si ya se está demasiado cerca, solo se puede salir
const open = (x, z) => { if (!inside(x, z)) return false; const F = world.floor; if (!F) return !blocked(x - me.p.x, z - me.p.z); const d = F.at(x, z); return d >= BODY || d > F.at(me.p.x, me.p.z) + 1e-5; };
function walk(dt) {
  if (view() === 'hand' && noLock && state === 'play' && ptr.over && !ui.panel) { const e = 36, x = ptr.cx < e ? 1 - ptr.cx / e : ptr.cx > innerWidth - e ? (innerWidth - ptr.cx) / e - 1 : 0, y = ptr.cy < e ? 1 - ptr.cy / e : ptr.cy > innerHeight - e ? (innerHeight - ptr.cy) / e - 1 : 0, k = down ? .5 : 1.9; if (x || y) { turn(-x * k * dt, -y * k * .7 * dt, 1); if (down) pts.push({ yaw: me.yaw, pitch: me.pitch }); } }
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + stick.y, s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x, up = (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0) + stick.up;
  if (f || s || up) me.goal = null; const sp0 = (keys.ShiftLeft && !sp.on ? 3.4 : 1.7) * (sp.on ? .55 : 1), sy = Math.sin(me.yaw), cy = Math.cos(me.yaw), w = new THREE.Vector3((-sy * f + cy * s), 0, (-cy * f - sy * s)); if (w.lengthSq() > 1) w.normalize(); w.multiplyScalar(sp0); me.v.lerp(w, 1 - Math.exp(-dt * 9));
  const y = world.cfg.y, low = world.cfg.walk.reduce((h, r) => r[4] && me.p.x >= r[0] && me.p.x <= r[2] && me.p.z >= r[1] && me.p.z <= r[3] ? Math.min(h, r[4]) : h, y[1]); me.y = clamp(me.y + up * dt * 1.5, y[0], low);
  if (me.goal) { me.out = null; const g = me.goal, k = 1 - Math.exp(-dt * 5); me.p.x += (g.x - me.p.x) * k; me.p.z += (g.z - me.p.z) * k; me.y += (g.y - me.y) * k; let dy = g.yaw - me.yaw; dy -= Math.PI * 2 * Math.round(dy / Math.PI / 2); me.yaw += dy * k; me.pitch += (g.pitch - me.pitch) * k; if (Math.abs(dy) < .002 && Math.hypot(g.x - me.p.x, g.z - me.p.z) < .004) me.goal = null; }
  else { const nx = me.p.x + me.v.x * dt, nz = me.p.z + me.v.z * dt, F = world.floor, out = me.out ||= F && (F.at(me.p.x, me.p.z) < BODY - .03 || !inside(me.p.x, me.p.z)) && F.near(me.p.x, me.p.z, BODY + .01, inside), q = F && !out && F.slide(nx, nz, BODY); if (out) { const k = 1 - Math.exp(-dt * 12); me.p.x += (out[0] - me.p.x) * k; me.p.z += (out[1] - me.p.z) * k; me.v.set(0, 0, 0); if (Math.hypot(out[0] - me.p.x, out[1] - me.p.z) < .01) me.out = null; } /* a medio cruzar un mueble: sale solo */ else if (q && inside(q[0], q[1]) && F.at(q[0], q[1]) >= Math.min(BODY - .01, F.at(me.p.x, me.p.z))) [me.p.x, me.p.z] = q; else { if (open(nx, me.p.z)) me.p.x = nx; else me.v.x = 0; if (open(me.p.x, nz)) me.p.z = nz; else me.v.z = 0; } }
  const m = Math.hypot(me.v.x, me.v.z); me.bob += m * dt * 5.2; me.p.y += (me.y - me.p.y) * (1 - Math.exp(-dt * 10)); camera.position.copy(me.p); camera.position.y += sp.on ? 0 : Math.sin(me.bob) * .009 * Math.min(1, m); camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ'); camera.updateMatrixWorld();
}
// colocarse de frente a un muro
function face(s, at, d = view() === 'hand' ? .85 : 1.75) { if (Math.abs(s.n.y) > .7) return ui.toast('Mira a una pared para ponerte de frente'); const c = at || s.toWorld(s.W / 2, s.H / 2), g = c.clone().addScaledVector(s.n, d); const r = world.cfg.walk.reduce((b, r) => { const x = clamp(g.x, r[0], r[2]), z = clamp(g.z, r[1], r[3]), q = Math.hypot(x - g.x, z - g.z); return q < b[0] ? [q, x, z] : b; }, [1e9, g.x, g.z]), o = world.floor?.near(r[1], r[2], BODY + .02, inside); if (o) [r[1], r[2]] = o; const y = clamp(c.y, ...world.cfg.y); me.goal = { x: r[1], z: r[2], y, yaw: Math.atan2(s.n.x, s.n.z), pitch: Math.atan2(c.y - y, d) * .9 }; }

// ── Puntería y trazo ──────────────────────────────────────────────────────
const ptr = { x: innerWidth / 2, y: innerHeight / 2, seen: false }, pts = [], nd = new THREE.Vector2(), stick = { x: 0, y: 0, up: 0 }; let down = false, look = null, hit = null, lastSurf = null, state = 'intro', stencil = null;
// qué hay bajo la mira: un muro principal o, si no, un plano provisional sobre lo que sea que toque
const right = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
// de qué está hecho lo que hay debajo, para que cada superficie suene a lo suyo
const stuff = o => o.userData.stuff ||= o.userData.glass ? 'vidrio' : (n => /vidri|cristal|espejo|glass/i.test(n) ? 'vidrio' : /azulej|modular|baldosa|cer[aá]mica|ba[nñ]era|lavabo/i.test(n) ? 'azulejo' : /madera|marco|jamba|mueble|tabla|triplay|cierre|^puerta[A-C]\b/i.test(n) ? 'madera' : /tela|colch|sof|cortina|lona|toldo|ropa|bandera|cuero|goma/i.test(n) ? 'tela' : /tren|puerta|techot|metal|persiana|shutter|corru|^cont|camion|cabina|furgon|^auto|coche|chapa|panel|acero|hierro|reja|nevera|bidon|tanque|oxido|carcasa|tubo/i.test(n) || (o.material?.metalness > .45) ? 'metal' : 'muro')((o.material?.name || '') + ' ' + (o.name || ''));
const land = (h, dir) => {
  const n = h.face.normal.clone(), s = h.object.userData.surface; if (n.dot(dir) > 0) n.negate(); const o = { p: h.point, d: h.distance, n, glass: !!h.object.userData.glass, mat: stuff(h.object) };
  if (s && n.dot(s.n) > .5) { const q = s.toPx(h.point, {}); if (q.x > 0 && q.y > 0 && q.x < s.W && q.y < s.H) return Object.assign(o, { s, x: q.x, y: q.y }); }
  right.set(Math.cos(me.yaw), 0, -Math.sin(me.yaw)); return Object.assign(o, { s: new Chart(h.point, n, Math.abs(n.y) > .8 ? right : new THREE.Vector3().crossVectors(UP, n), world.atlas.ppm), x: 0, y: 0 });
};
function aim(x, y) { nd.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(nd, camera); const h = ray.intersectObjects(world.solid, false)[0]; return h ? land(h, ray.ray.direction) : null; }
sp.probe = (o, d, far = 40) => { const h = sp.trace(o, d, far); return h ? land(h, d) : null; };
// En handstyle la lata está donde está tu cuerpo: pegado al muro sale fina y cargada; de lejos, ancha y transparente
let fixD = sp.p.dist, arm = 1, uiT = 0, uiD = 0; const bodyD = D => { const b = .072 * Math.pow(Math.max(.2, D), 1.5); return .015 + Math.max(0, b - .015) * THREE.MathUtils.smoothstep(D, .3, .75); };
// El brazo mide lo que mide: desde el hombro, la lata llega a 85 cm. Más allá la mano se queda atrás, la línea se abre
// y se apaga antes de tocar el muro. Para una línea más larga hay que caminar.
// las herramientas tocan el muro: alargan el brazo lo que miden y, si no llegan, no rayan
const ARM = .85, sho = new THREE.Vector3(); let noArm = 0, armT = -9;
const beyond = p => { sho.set(Math.cos(me.yaw), 0, -Math.sin(me.yaw)).multiplyScalar(.12).add(me.p); sho.y -= .2; return sho.distanceTo(p) - ARM; };
// cuánto va estirado el brazo: 1 del todo hacia el muro, -1 recogido. Con un marcador, apretar es empujar
const ext = () => { if (sp.cap.nib) return ((sp.p.nw || 1) - 1) * 1.1; const h = view() === 'hand', b = sp.cap.jet ? .3 : .1, v = h ? arm : sp.p.dist / b, l = Math.log(v), lim = Math.log(l < 0 ? h ? .35 : .25 : h ? 2.5 : 4); return Math.min(1, l / lim) * (l < 0 ? 1 : -1); };
let gap = 0; const lost = dt => { noArm = sp.on && sp.fall < .12 && dt < 1 ? noArm + dt : 0; if (noArm > .35 && last - armT > 6000) { armT = last; ui.toast('Tu brazo no llega: acércate o camina mientras pintas'); } };
function reach(dt) {
  const N = sp.cap.nib; if (N) { const q = view() === 'hand' && hit ? beyond(hit.p) - N.reach : 0; sp.fall = 1 - THREE.MathUtils.smoothstep(q, 0, .07); gap = Math.max(0, q); if (view() === 'hand') lost(dt); return; }
  if (view() !== 'hand' || !hit) { sp.fall = 1; return; } if (sp.cap.jet) { const D = beyond(hit.p) + .5; sp.p.dist += (clamp(D * .34 * arm, .08, DIST[1]) - sp.p.dist) * (1 - Math.exp(-dt * 16)); sp.fall = 1 - .97 * THREE.MathUtils.smoothstep(D, 3.4, 5.2); lost(dt); return; } const need = beyond(hit.p), d = clamp(Math.max(bodyD(sp.on ? vD : nearD) * arm, need), ...DIST); sp.fall = 1 - .97 * THREE.MathUtils.smoothstep(Math.max(need, d * .8), .42, .85);
  lost(dt);
  sp.p.dist += (d - sp.p.dist) * (1 - Math.exp(-dt * 16)); uiT += dt; if (!sp.on && uiT > .14 && Math.abs(sp.p.dist / uiD - 1) > .03) { uiT = 0; uiD = sp.p.dist; ui.dist(); }
}
// el trazo vive en un plano que mira al ojo y se proyecta sobre lo que haya debajo: cambiar de pared o de objeto no lo corta
// Al saltar a algo más lejano o cercano la línea conserva en pantalla el grosor que traía y lo va ajustando a lo largo del recorrido
// con marcadores el plano es paralelo al muro: la línea mide lo mismo de frente que de lado
const onWall = (dir, h) => sp.cap.nib && h && h.n.dot(dir) < -.12; const lensAt = (dir, h) => { if (!onWall(dir, h)) return new Lens(camera.position, dir, vD, right, PPM); wN.copy(h.n).negate(); const L = new Lens(camera.position, wN, Math.max(.12, tmp.copy(h.p).sub(camera.position).dot(wN)), Math.abs(h.n.y) > .8 ? right : wR.crossVectors(UP, h.n), PPM); L.flat = true; return L; }, wN = new THREE.Vector3(), wR = new THREE.Vector3();
let nearD = 1.2, vD = 1.2; const PPM = touch ? 420 : 600, last3 = new THREE.Vector3();
function trail(h, dir, dt) { const a = dir.distanceTo(last3); last3.copy(dir); vD *= Math.pow(h.d / vD, 1 - Math.exp(-a / .11 - dt * 5)); nearD = h.d; }
function strokes(dt) {
  if (down && !stencil && !cut.on) {
    if (view() === 'hand') { ptr.x = innerWidth / 2; ptr.y = innerHeight / 2; }
    const list = pts.length ? pts.splice(0) : [{ x: ptr.x, y: ptr.y }], n = list.length; let run = [], first = true; const push = () => { if (run.length) sp.move(run, dt * run.length / n); run = []; };
    for (const q of list) {
      if (q.yaw != null) { camera.rotation.set(q.pitch, q.yaw, 0, 'YXZ'); camera.updateMatrixWorld(); } const h = q.yaw != null ? aim(ptr.x, ptr.y) : aim(q.x, q.y), dir = ray.ray.direction; if (h) hit = h; right.set(Math.cos(me.yaw), 0, -Math.sin(me.yaw));
      if (!sp.on) { nearD = vD = h ? h.d : nearD; last3.copy(dir); sp.far = 0; reach(1); const L = lensAt(dir, h); L.hit = h; if (L.flat) { const q = L.toPx(h.p, {}); sp.begin(L, q.x, q.y); } else sp.begin(L, 0, 0); first = false; }
      else {
        if (h) { trail(h, dir, dt / n); sp.far = Math.max(h.d, sp.far * Math.exp(-dt / n * 9)); }
        const L = sp.surf, wall = onWall(dir, h); if (first || (L.flat ? !wall || h.n.dot(L.n) < .985 || Math.abs(tmp.copy(h.p).sub(L.E).dot(L.w) / L.D - 1) > .02 || L.E.distanceTo(camera.position) > .04 : wall || dir.dot(L.w) < .975 || Math.abs(vD / L.D - 1) > .05)) { push(); const N = lensAt(dir, h), pd = sp.p.dist; N.hit = h || L.hit; reach(1); if (view() === 'hand') sp.dE *= sp.p.dist / pd; sp.rebase(N); first = false; } else if (h) L.hit = h;
      }
      run.push(sp.surf.toPx(sp.surf.flat && h ? h.p : tmp.copy(camera.position).addScaledVector(dir, vD), {}));
    }
    push();
  } else { pts.length = 0; if (view() === 'hand') { ptr.x = innerWidth / 2; ptr.y = innerHeight / 2; } hit = aim(ptr.x, ptr.y); if (hit) nearD = hit.d; }
  if (!sp.on) reach(dt); sp.pulling = !!(keys.ShiftLeft || keys.ShiftRight || pullBtn) && sp.on; sp.update(dt);
}
// pre: clic derecho antes de pintar, para entrar con la línea ya abierta
let pullBtn = false, pre = false; const aimC = new THREE.Color(), tmp = new THREE.Vector3(), wT = new THREE.Vector3(), nT = new THREE.Vector3(0, 0, 1), vT = new THREE.Vector3(0, 1, 0), look0 = new THREE.Raycaster(), M = new THREE.Matrix4(), FWD = new THREE.Vector3(0, 0, 1); look0.firstHitOnly = true; let wOK = false, wd = .1;
const clear = (o, d, far) => { look0.far = far; look0.ray.origin.copy(o); look0.ray.direction.copy(d); return look0.intersectObjects(world.solid, false)[0]?.distance ?? 9; };
function hand(dt) {
  const act = sp.on || !!sp.flick, L = act && sp.surf?.lens ? sp.surf : null, at = L ? sp.probe(L.E, L.ray(sp.f.x, sp.f.y)) || Object.assign({}, L.hit, { p: L.toWorld(sp.f.x, sp.f.y) }) : hit, s = L ? at.s || L : hit?.s, play = state === 'play', nib = sp.cap.nib, U = world.env, K = U.uAimK.value, tool = stencil || cut.on; K.set(0, 0); cone.visible = false; const cm = ui.phone?.cam.on; rig.group.visible = play && prefs.canOn && !(cm && ui.phone.cam.age > .3); let r = .02;
  if (s && play && !cm && !(touch && !down && !act && view() !== 'hand')) {
    const d = wd = nib ? gap + (act ? 0 : .02) : act ? sp.live.d : pre ? Math.max(sp.p.dist, sp.distFor(sp.flareTo(sp.law(sp.p.dist).w))) : sp.p.dist, w = at.p, an = at.n || s.n; r = act ? sp.live.r : sp.law(d).w / 2; const nr = 1 - Math.exp(-dt * (act ? 14 : 40)); wT.copy(w); nT.lerp(an, nr).normalize(); vT.lerp(s.v, nr).normalize(); wOK = true; U.uAim.value.set(w.x, w.y, w.z, Math.max(.004, r * (L ? w.distanceTo(L.E) / L.D : 1))); U.uAimN.value.copy(an); right.set(Math.cos(me.yaw), 0, -Math.sin(me.yaw)); U.uAimV.value.copy(right).cross(tmp.copy(w).sub(camera.position)).normalize(); K.x = tool ? 0 : act ? .3 : .85;
    const c = sp.cap, l = sp.law(d), a = sp.p.angle * Math.PI / 180, f = c.flat || 1, m = sp.p.flareMode, P = sp.paint.rgb, er = sp.p.erase; U.uAimS.value.set(f, c.flat ? Math.cos(a) : 1, c.flat ? Math.sin(a) : 0, act || er || sp.p.flare <= .02 || m === 'off' || m === 'needle' ? 0 : sp.flareTo(r * 2) / 2); aimC.setRGB(...P, THREE.SRGBColorSpace); U.uAimC.value.set(aimC.r, aimC.g, aimC.b, act || er ? 0 : .7 * (1 - Math.exp(-l.tau * .9))); U.uAimH.value.set(l.hard, l.hollow, l.core, er ? 1 : 0);
    const sh = tmp.copy(w).addScaledVector(s.u, .02).addScaledVector(s.v, -.11 - d * .2); U.uCan.value.set(sh.x, sh.y, sh.z, .055 + d * .35); K.y = rig.group.visible ? rig.g * .5 / (1 + d * 6) : 0;
  } else if (!act && !hit) wOK = wOK && rig.p > 0;
  if (!play) return; rig.update(dt, { cam: camera, ext: ext(), angle: sp.p.angle * Math.PI / 180, act, w: wOK ? wT : null, n: nT, up: vT, d: wd, D: hit?.d ?? 6, low: !!tool || cm, phone: !!ui.phone.on && !touch, vel: [sp.vx || 0, sp.vy || 0], yaw: me.yaw, pitch: me.pitch, bob: me.bob, move: sp.on ? 0 : Math.hypot(me.v.x, me.v.z), aspect: camera.aspect, corto: touch && innerHeight < 520, clear, reach: nib ? view() === 'hand' ? ARM + nib.reach + .12 : 3.4 : view() === 'hand' ? 1.05 : 2.4 });
  if (sp.on && !nib && rig.group.visible) { cone.visible = true; const v = tmp.copy(wT).sub(rig.nozzle), L = v.length(); cone.position.copy(rig.nozzle); cone.quaternion.setFromUnitVectors(FWD, v.divideScalar(L || 1)); cone.scale.set(Math.max(.004, r * 1.1), Math.max(.004, r * 1.1), L); cone.material.uniforms.t.value = Math.random() * 90; }
}
const cone = new THREE.Mesh(new THREE.CylinderGeometry(1, .035, 1, 20, 1, true).translate(0, .5, 0).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color() }, t: { value: 0 } }, vertexShader: 'varying vec2 u;varying vec3 n,e;void main(){u=uv;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform vec3 c;uniform float t;varying vec2 u;varying vec3 n,e;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}void main(){float f=pow(abs(dot(normalize(n),normalize(e))),1.5);gl_FragColor=vec4(c,f*(.12+.22*h(floor(gl_FragCoord.xy*.5)+t))*(1.-u.y*.55));}' })); cone.frustumCulled = false;

// ── Modos de cámara ───────────────────────────────────────────────────────
// hand: la vista sigue al ratón y se pinta con la mira (handstyle) · fixed: cámara quieta y se pinta con el cursor
let noLock = touch, locked = false; const view = () => prefs.view;
// el navegador puede negar el ratón un momento: con otra ventana al frente o justo después de Esc. Se vuelve a pedir,
// y solo si se niega con el juego delante se pasa a girar con los bordes (y aun así se sigue probando en cada clic)
let asked = -9e9, denied = 0, again = 0;   // asked: cuándo se pidió, por si el navegador no contesta
function lock(left = 6) {
  clearTimeout(again); if (touch || performance.now() - asked < 800 || view() !== 'hand' || locked || state !== 'play' || (ui.panel && ui.panel !== 'cam')) return;
  const fail = e => {
    asked = -9e9; if (locked) return; const n = e?.name || '', here = document.hasFocus();
    if (n === 'NotSupportedError' || n === 'TypeError' || (n === 'WrongDocumentError' && here && ++denied > 1)) noLock = true;
    else if (left > 0 && navigator.userActivation?.isActive) again = setTimeout(lock, 260, left - 1);
    ui.mode();
  };
  try { asked = performance.now(); const p = canvas.requestPointerLock(); if (p?.then) p.then(() => { asked = -9e9; }, fail); else asked = -9e9; } catch (e) { fail(e); }
}
function unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; if (locked) { noLock = false; denied = 0; } if (!locked && down) release({}); ui.mode(); });
function setView(v) { if (down) release({}); if (prefs.view !== 'hand') fixD = sp.p.dist; prefs.view = v; if (v !== 'hand') sp.p.dist = fixD; arm = 1; tc.look = false; ui.dist(); savePrefs(); if (v === 'hand') lock(); else unlock(); look = null; ui.mode(true); }

// ── Entrada ───────────────────────────────────────────────────────────────
const fingers = new Map(); let pinch = null;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  if (state !== 'play') return; sound.start(); if (ui.panel === 'cam') return lens(e); if (e.pointerType === 'touch') { if (ui.panel) return ui.close(); try { canvas.setPointerCapture(e.pointerId); } catch {} return tdown(e); } const had = ui.panel; ui.close(); const hand = view() === 'hand'; if (hand && !locked) { lock(); if (!noLock) return; } if (hand && had) return; if (!locked) try { canvas.setPointerCapture(e.pointerId); } catch {} if (!hand) { ptr.x = e.clientX; ptr.y = e.clientY; }
  if (e.button === 2 || e.button === 1) { if (hand) pre = e.button === 2 && !cut.on && !stencil; else look = { x: e.clientX, y: e.clientY }; return; } if (e.button !== 0) return;
  if (cut.on) { if (!hand) hit = aim(ptr.x, ptr.y); cut.down(hit); return; } if (stencil) { putStencil(); return; } if (e.altKey) { pick(); return; } start(e, false);
}); let downT = 0;
// ── Táctil: todo con un dedo ──────────────────────────────────────────────
// handstyle: el dedo mira y apunta; el botón de la lata pinta, y ese mismo dedo lleva el trazo. También vale tocar y volver a arrastrar.
// cámara fija: el dedo pinta donde toca; con «Mirar» encendido, gira la vista
const tc = { id: null, look: false, pull: false, st: false, t: 0, x: 0, y: 0, hx: 0, hy: 0 }, each = e => { const c = e.getCoalescedEvents?.() || []; return c.length ? c : [e]; };
const swipe = (dx, dy) => { turn(dx, dy, (down ? .0025 : .0046) * prefs.sens * (camera.fov / 62)); if (down && view() === 'hand') pts.push({ yaw: me.yaw, pitch: me.pitch }); };
function press(id, x, y) { const hand = view() === 'hand'; if (cut.on) { if (!hand) hit = aim(x, y); return cut.down(hit); } if (stencil) { if (hand) putStencil(); else tc.st = true; return; } tc.id = id; start({ pointerType: 'touch', clientX: x, clientY: y }, tc.pull); }
function tdown(e) {
  const x = e.clientX, y = e.clientY, now = performance.now(), f = { x, y, x0: x, y0: y, t: now, m: 0, look: true }; ptr.x = x; ptr.y = y; ptr.seen = true; fingers.set(e.pointerId, f); if (fingers.size > 2) return;
  if (fingers.size === 2) { if (down && view() === 'hand') return; if (down) { down = false; tc.id = null; document.body.classList.remove('painting'); if (sp.on) { sp.on = false; sp.commit(); if (now - downT < 180) sp.undo(); } lastSurf = null; } tc.st = false; const [a, b] = [...fingers.values()]; pinch = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; return; }
  if (view() === 'hand') { if (now - tc.t < 320 && Math.hypot(x - tc.x, y - tc.y) < 48) press(e.pointerId, x, y); return; } if (tc.look || !aim(x, y)) return; f.look = false; press(e.pointerId, x, y);
}
function tmove(e) {
  const f = fingers.get(e.pointerId); if (!f) return; if (pinch) { f.x = e.clientX; f.y = e.clientY; const [a, b] = [...fingers.values()], x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, d = Math.hypot(a.x - b.x, a.y - b.y); if (stencil) stencil.h = clamp(stencil.h * d / (pinch.d || d), .1, 6); else { turn(x - pinch.x, y - pinch.y, .0042); const k = (d - pinch.d) * .054; me.v.x -= Math.sin(me.yaw) * k; me.v.z -= Math.cos(me.yaw) * k; } pinch = { x, y, d }; return; }
  if (f.look) for (const q of each(e)) { swipe(q.clientX - f.x, q.clientY - f.y); f.x = q.clientX; f.y = q.clientY; } else { ptr.x = f.x = e.clientX; ptr.y = f.y = e.clientY; if (down) each(e).slice(-24).forEach(q => pts.push({ x: q.clientX, y: q.clientY })); } f.m = Math.max(f.m, Math.hypot(f.x - f.x0, f.y - f.y0));
}
function tup(e) { const f = fingers.get(e.pointerId), now = performance.now(); look = null; fingers.delete(e.pointerId); if (fingers.size < 2) pinch = null; if (!f) return; if (now - f.t < 230 && f.m < 12 && !down) { tc.t = now; tc.x = f.x; tc.y = f.y; } else tc.t = 0; if (tc.st) { tc.st = false; hit = aim(f.x, f.y) || hit; putStencil(); } drop(e.pointerId); }
const drop = id => { if (cut.on && cut.dn) cut.up(hit); if (tc.id === id) { tc.id = null; finish(); } };
// el botón grande: mantenerlo pinta y arrastrarlo mueve la mira
function thumb(t, e) { if (t === 'd') { if (state !== 'play') return; sound.start(); if (ui.panel) ui.close(); tc.hx = e.clientX; tc.hy = e.clientY; press(e.pointerId, innerWidth / 2, innerHeight / 2); } else if (t === 'm') for (const q of each(e)) { swipe(q.clientX - tc.hx, q.clientY - tc.hy); tc.hx = q.clientX; tc.hy = q.clientY; } else drop(e.pointerId); }
// con la cámara del celular arriba: clic dispara, clic derecho suelta el cursor para tocar la pantalla
function lens(e) { const c = ui.phone.cam; if (e.pointerType === 'touch') { look = { x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch {} return; } if (locked) { if (e.button === 2) { unlock(); c.say('Cursor libre · clic fuera para volver a mirar', 2200); } else if (e.button === 0) c.press(); return; } if (view() === 'hand' && !noLock) lock(); else look = { x: e.clientX, y: e.clientY }; }
function start(e, wide) { const hand = view() === 'hand'; down = true; pre = false; pullBtn = sp.pulling = wide; sp.commit(); sp.gid++; downT = performance.now(); lastSurf = null; pts.length = 0; pts.push(hand ? { yaw: me.yaw, pitch: me.pitch } : { x: e.clientX, y: e.clientY }); sp.press = e.pointerType === 'pen' ? .3 + e.pressure * 1.1 : 1; document.body.classList.add('painting'); }
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch' && ui.panel !== 'cam') return tmove(e);
  if (down && e.pointerType === 'mouse') { if (e.buttons && !(e.buttons & 1)) return release(e); pullBtn = !!(e.buttons & 2); }
  // con el derecho ya apretado, el izquierdo llega como movimiento: el trazo empieza abierto y se cierra al soltar el derecho
  else if (pre && e.pointerType === 'mouse') { if (!(e.buttons & 2)) pre = false; else if (e.buttons & 1) start(e, true); }
  if (ui.wheelOn) { ui.wheelMove(e, locked); return; } const cm = ui.panel === 'cam'; if (cm && !locked) { if (look) { turn(e.clientX - look.x, e.clientY - look.y, ui.phone.cam.speed() * 1.3); look.x = e.clientX; look.y = e.clientY; } return; } if (view() === 'hand') { if (state !== 'play' || (ui.panel && !cm) || (!locked && !noLock)) return; const c = e.getCoalescedEvents?.() || []; for (const q of (c.length ? c : [e])) { let dx = q.movementX, dy = q.movementY; if (noLock) { dx = ptr.over ? q.clientX - ptr.cx : 0; dy = ptr.over ? q.clientY - ptr.cy : 0; ptr.cx = q.clientX; ptr.cy = q.clientY; ptr.over = true; } if (Math.abs(dx) + Math.abs(dy) > 500) continue; turn(dx, dy, (cm ? ui.phone.cam.speed() : .0021 * (down ? .6 : 1)) * prefs.sens * (camera.fov / 62)); if (down) pts.push({ yaw: me.yaw, pitch: me.pitch }); } return; }
  ptr.x = e.clientX; ptr.y = e.clientY; ptr.seen = true; if (look) { turn(e.clientX - look.x, e.clientY - look.y, .0032); look.x = e.clientX; look.y = e.clientY; return; }
  if (down) { if (e.pointerType === 'pen') sp.press = .3 + e.pressure * 1.1; const c = e.getCoalescedEvents?.() || []; (c.length ? c : [e]).slice(-24).forEach(q => pts.push({ x: q.clientX, y: q.clientY })); }
});
const turn = (dx, dy, k) => { me.goal = null; me.yaw -= dx * k; me.pitch = clamp(me.pitch - dy * k * (prefs.invY ? -1 : 1), -1.35, 1.35); };
canvas.addEventListener('pointerleave', () => { ptr.over = false; });
const finish = () => { pullBtn = false; if (!down) return; strokes(1 / 240); down = false; if (sp.on) sp.end(); lastSurf = null; document.body.classList.remove('painting'); };
const release = e => { if (e.pointerType === 'touch') return tup(e); if (cut.on && cut.dn) cut.up(hit); pre = false; look = null; tc.id = null; finish(); };
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release); addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (down) release({}); look = null; });
canvas.addEventListener('wheel', e => { e.preventDefault(); if (state !== 'play' || ui.wheelOn) return; if (ui.panel === 'cam') return ui.phone.cam.wheel(e); if (cut.on) { cut.wheel(e); return; } if (stencil) { if (e.altKey) setStOp(prefs.stOp - Math.sign(e.deltaY || e.deltaX) * .05); else if (e.shiftKey) stencil.a += Math.sign(e.deltaY || e.deltaX) * .06; else stencil.h = clamp(stencil.h * Math.exp(-e.deltaY * .001), .1, 6); return; } if (e.ctrlKey) { prefs.fov = clamp(prefs.fov + Math.sign(e.deltaY) * 3, 28, 80); resize(); savePrefs(); return; } if (cur.cap.nib && !(e.shiftKey && cur.cap.flat)) { const w = sp.p.nw || 1; setPress(w - Math.sign(e.deltaY) * .05); if (sp.p.nw === w) rig.bump(-clamp(e.deltaY / 100, -1, 1)); return; } if (down) { sp.hold = clamp(sp.hold + e.deltaY * .00045, .012 - sp.p.dist, .5); return; } if (e.shiftKey && cur.cap.flat) return setAngle(sp.p.angle - Math.sign(e.deltaY || e.deltaX) * 5); if (view() === 'hand') { const a = clamp(arm * Math.exp(e.deltaY * .0011), .35, 2.5); if (a === arm) rig.bump(-clamp(e.deltaY / 100, -1, 1)); arm = a; return; } setDist(sp.p.dist * Math.exp(e.deltaY * .0011)); }, { passive: false });
canvas.addEventListener('dblclick', e => { if (e.shiftKey) return; });
const DIST = [.015, 1.1]; const setDist = d => { if (view() === 'hand') { const b = bodyD(hit?.d || 1); arm = clamp(d / b, .35, 2.5); d = b * arm; } else fixD = clamp(d, ...DIST); sp.p.dist = clamp(d, ...DIST); ui.dist(); savePrefs(); };
addEventListener('keydown', e => {
  if (e.target.matches?.('input,select,textarea')) { if (e.code === 'Escape') { e.target.blur(); ui.close(); } return; } if (state !== 'play') { if (state === 'ready' && (e.code === 'Enter' || e.code === 'Space')) enter(); return; }
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; } if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') { e.preventDefault(); redo(); return; } if (e.ctrlKey || e.metaKey) return; if (ui.panel === 'cam' && ui.phone.cam.key(e)) return; if (/^(Space|Arrow|Tab)/.test(e.code)) e.preventDefault(); if (e.repeat) return; keys[e.code] = true;
  const n = /^Digit([1-8])$/.exec(e.code); if (n) return setCap(prefs.tag ? TOOLS.find(c => c.id === prefs.tslots[n[1] - 1]) : CAPS.find(c => c.id === prefs.slots[n[1] - 1]));
  ({ Space: () => setView(prefs.view === 'hand' ? 'fixed' : 'hand'), KeyB: black, KeyC: () => ui.toggle('caps'), Tab: () => ui.toggle('rack'), KeyT: () => ui.phone.toggle(), KeyY: () => setTag(!prefs.tag), KeyU: () => ui.toggle('mixer'), Comma: () => setAngle(sp.p.angle + 15), Period: () => setAngle(sp.p.angle - 15), KeyF: () => ui.toggle('flare'), KeyM: () => ui.toggle('scenes'), KeyO: () => ui.toggle('settings'), KeyX: () => setErase(!sp.p.erase), KeyR: doShake, KeyP: () => ui.toggle('cam'), KeyN: () => cut.on ? (cut.stop(), ui.open('cut')) : ui.panel === 'cut' ? ui.close() : prefs.cut ? cut.again() : ui.toggle('cut'), KeyZ: () => cut.peel(hit, e.shiftKey), KeyL: () => cut.layer(), KeyG: () => ui.wheelOpen(), KeyH: () => document.body.classList.toggle('clean'), KeyV: () => { const s = hit?.s || world.surfaces[0]; face(s, hit?.s ? hit.p : null); }, BracketLeft: () => setDist(sp.p.dist / 1.15), BracketRight: () => setDist(sp.p.dist * 1.15), Escape: () => { if (cut.on) cut.esc(); else if (stencil) setStencil(null); else ui.close(); } })[e.code]?.();
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyG') ui.wheelClose(true); });

// ── Lata, cap y herramientas ──────────────────────────────────────────────
const cur = { line: LINES[0], color: null, cap: CAPS[4] };
const BLACK = { code: 'BLK 9001', name: 'Black', hex: '030506', fx: '' }; let before = null;
// el negro de la sesión es el último que se usó, con su lata; si aún no hay ninguno, el de la línea que se tiene en la mano
const ink = () => { const b = prefs.black, l = b && LINES.find(q => q.id === b.l); if (l) return { line: l, color: { code: b.code, name: b.name, hex: b.hex, fx: b.fx } }; const own = blackOf(cur.line); return own ? { line: cur.line, color: own } : { line: LINES[0], color: BLACK }; };
function black() {
  if (!isBlack(cur.color.hex)) { before = [cur.line, cur.color]; const b = ink(); return setColor(b.line, b.color); }
  if (!before) { const r = [...ui.rec].sort((a, b) => b.t - a.t).find(q => !isBlack(q.hex)); if (!r) return ui.toast('Elige un color y B te lleva y te trae del negro'); before = [LINES.find(q => q.id === r.l) || LINES[0], { code: r.code, name: r.name, hex: r.hex, fx: r.fx }]; }
  const [l, c] = before; before = null; setColor(l, c);
}
const gloss = c => /matt/i.test(c.name) ? .92 : /satin/i.test(c.name) ? .42 : /gloss/i.test(c.name) ? .14 : null;
const sp_lum = h => .2126 * parseInt(h.slice(0, 2), 16) / 255 + .7152 * parseInt(h.slice(2, 4), 16) / 255 + .0722 * parseInt(h.slice(4, 6), 16) / 255;   // los oscuros cubren más
// el cromo es metal vivo: la muestra de la carta (gris medio) se sube a plata, oro o cobre brillantes
function vivid(c, fx) { if (fx !== 'chrome') return c; const mx = Math.max(...c), sat = 1 - Math.min(...c) / Math.max(mx, .01), k = Math.max(1, (.88 - .13 * Math.min(1, sat * 2)) / Math.max(mx, .01)); return c.map(v => Math.min(1, v * k)); }
function setColor(line, color, quiet) { cur.line = line; cur.color = color; prefs.line = line.id; prefs.color = color; if (isBlack(color.hex)) prefs.black = { l: line.id, code: color.code, name: color.name, hex: color.hex, fx: color.fx || '' }; const f = FINISH[color.fx || ''], h = color.hex; sp.commitSoft?.(); sp.paint = { rgb: vivid([0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255), color.fx), m: f.m, r: gloss(color) ?? f.r ?? line.rough, n: f.n, load: f.load * (1 + .9 * Math.max(0, 1 - sp_lum(h) * 6)), press: line.press }; const put = () => { can.userData.set(line, color, cur.cap.nib || cur.cap.jet ? CAPS[4] : cur.cap); if (isTool(cur.cap)) toolG?.userData.set(cur.cap, h); }; quiet || state !== 'play' ? put() : rig.swap(put); cone.material.uniforms.c.value.set('#' + h); if (sp.p.erase) setErase(false); ui.current(); if (!quiet) { setTimeout(() => isTool(cur.cap) ? sound.grab(cur.cap.id) : doShake(.6), 300); ui.recent(line, color); } savePrefs(); }
// cuánto se aplasta la punta contra el muro
function setPress(v) { sp.p.nw = clamp(Math.round(v * 100) / 100, .7, 1.4); ui.dist(); savePrefs(); }
// ── Tag mode ──────────────────────────────────────────────────────────────
const isTool = c => !!(c.nib || c.jet); let toolG = null, shots = null, kz = null, kitOK = false;
// el estuche de Tag mode: se arma mientras carga el mapa y se compila en segundo plano
// Todo lo que puede aparecer en la escena se dibuja una vez, diminuto y frente a la cámara: la gráfica no termina de preparar un material hasta usarlo
async function debut() {
  if (!world.scene) return; const R = kitOK ? toolG.userData.samples() : new THREE.Group(), l = [cone, ghost], was = l.map(o => [o.visible, o.position.clone(), o.scale.clone()]), at = new THREE.Vector3(0, 0, -.6).applyQuaternion(camera.quaternion).add(camera.position); if (!ghost.material.map) { ghost.material.map = new THREE.DataTexture(new Uint8Array(4), 1, 1); ghost.material.map.needsUpdate = true; ghost.material.needsUpdate = true; }
  l.forEach(o => { o.visible = true; o.position.copy(at); o.scale.setScalar(1e-4); }); R.position.copy(at); R.scale.setScalar(1e-4); world.scene.add(R); try { post.render(world.scene, camera, 0); } finally { world.scene.remove(R); l.forEach((o, i) => { o.visible = was[i][0]; o.position.copy(was[i][1]); o.scale.copy(was[i][2]); }); }
}
const box = () => { toolG ||= makeTool(); shots ||= new ToolShots(studio); };
const prep = () => { if (!toolG || !post.main) return; const R = toolG.userData.samples(); renderer.setRenderTarget(post.main); const p = renderer.compileAsync(R, camera, world.scene); renderer.setRenderTarget(null); return p; };
const kit = () => kz ||= (async () => { await loadTools(import.meta.url); box(); rig.mats = toolG.userData.mats; if (rig.envs) rig.env(...rig.envs); await prep(); await shots.warm(); kitOK = true; if (state === 'play') await debut(); })().catch(e => { kz = null; throw e; });
async function setTag(v, quiet) {
  if (v && !kitOK) { try { if (!quiet) ui.toast('Abriendo el estuche…'); await kit(); } catch (e) { console.warn(e); prefs.tag = false; ui.tag(); return ui.toast('No se pudieron cargar los marcadores. Revisa la conexión'); } }
  prefs.tag = v; setCap(v ? TOOLS.find(t => t.id === prefs.tool) || TOOLS[4] : CAPS.find(c => c.id === prefs.cap) || CAPS[4], quiet); ui.tag(); if (!quiet) ui.toast(v ? 'Tag mode: marcadores, mops, squeezers y más' + (touch ? '' : ' · clic derecho para apretar') : 'De vuelta a la lata'); savePrefs();
}
function setTool(c, quiet) {
  if (!prefs.tslots.includes(c.id)) { const i = Math.max(0, prefs.tslots.indexOf(prefs.tool)); prefs.tslots = prefs.tslots.map((s, k) => k === i ? c.id : s); }
  cur.cap = c; prefs.tool = c.id; sp.cap = c; if (c.flat) sp.p.angle = prefs.angs[c.id] ?? c.angle; if (c.jet && view() !== 'hand') sp.p.dist = clamp(Math.max(fixD, .3), ...DIST); const put = () => { if (!toolG || !isTool(cur.cap)) return; toolG.userData.set(cur.cap, cur.color?.hex || '111214'); toolG.userData.turn(cur.cap.flat ? sp.p.angle * Math.PI / 180 : 0); rig.hold(toolG, cur.cap); };
  quiet || state !== 'play' ? put() : rig.swap(put); if (!quiet) sound.grab(c.id); ui.caps(); ui.dist(); savePrefs();
}
function setCap(c, quiet) { if (!c) return; if (isTool(c)) return setTool(c, quiet); if (cur.cap && isTool(cur.cap)) { const back = () => { if (!isTool(cur.cap)) rig.hold(can, null); }; quiet || state !== 'play' ? back() : rig.swap(back); } prefs.tag = false; if (c.flat) sp.p.angle = prefs.angs[c.id] ?? sp.p.angle; if (!prefs.slots.includes(c.id)) { const i = Math.max(0, prefs.slots.indexOf(cur.cap?.id)); prefs.slots = prefs.slots.map((s, k) => k === i ? c.id : s); } cur.cap = c; prefs.cap = c.id; sp.cap = c; if (cur.color) can.userData.set(cur.line, cur.color, c); if (!quiet) sound.grab('cap'); ui.caps(); ui.dist(); savePrefs(); }
// ángulo de las caps biseladas (transversal, caligrafía, abanico)
function setAngle(v) { if (!cur.cap.flat) return ui.toast(prefs.tag ? 'El ángulo es para las puntas planas: biselado, ancho, jumbo, brocha y rodillo' : 'El ángulo es para las caps biseladas: Transversal, Calligraphy y Booster'); sp.p.angle = prefs.angs[cur.cap.id] = ((Math.round(v) % 180) + 180) % 180; if (isTool(cur.cap)) toolG?.userData.turn(sp.p.angle * Math.PI / 180); ui.angle(); savePrefs(); }
function setStOp(v) { prefs.stOp = clamp(Math.round(v * 100) / 100, .05, 1); ghost.material.opacity = prefs.stOp * .85; ui.stOp(); savePrefs(); }
function setErase(v) { sp.p.erase = v; if (v) { setStencil(null); cut.stop(); } ui.tools(); }
function doShake(T = 1.05) { if (rig.shake > .1) return; sound.start(); const f = sound.shake(T, rig.tl?.id); if (!f) return; rig.shake = rig.shk = T; rig.hz = f; }   // el oído y el ojo van con el mismo vaivén
function pick() { const s = hit?.s, A = world.atlas; if (!s) return; const q = s.free ? A.at(hit.p, hit.n) : hit, rt = s.free ? A.rt : s.rt; if (!q || !rt) return ui.toast('Ahí no hay pintura'); const b = new Uint8Array(4), one = new THREE.WebGLRenderTarget(1, 1); sp.commit(); sp.blitOne(rt, one, q.x, q.y); renderer.readRenderTargetPixels(one, 0, 0, 1, 1, b); one.dispose(); if (b[3] < 30) return ui.toast('Ahí no hay pintura'); const h = [0, 1, 2].map(i => Math.min(255, Math.round(b[i] / b[3] * 255)).toString(16).padStart(2, '0')).join(''); setColor(cur.line, { code: 'MIX', name: 'Tomado del muro', hex: h, fx: '' }); }
const undo = () => { if (sp.undo()) return; if (app.bin) return unclear(); ui.toast('No hay nada que deshacer'); }, redo = () => { if (!sp.redo()) ui.toast('No hay nada que rehacer'); };
// diseños propios: se guardan en este navegador
let own = []; const loadOwn = async () => { try { own = (await store.designs()).map(d => ({ ...d, url: URL.createObjectURL(d.blob) })).sort((a, b) => b.t - a.t); } catch (e) { console.warn(e); } ui.stencils(); };
async function addDesign(file) {
  if (!file) return; if (!/^image\//.test(file.type)) return ui.toast('Ese archivo no es una imagen. Prueba con PNG, JPG, WebP o SVG'); const u = URL.createObjectURL(file), im = new Image();
  try { im.src = u; await im.decode(); let w = im.naturalWidth || 1024, h = im.naturalHeight || 1024; const k = Math.min(1, 2048 / Math.max(w, h)) * (/svg/.test(file.type) ? 2048 / Math.max(w, h) / Math.min(1, 2048 / Math.max(w, h)) : 1); w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k)); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h); const blob = await new Promise(r => c.toBlob(r, /jpe?g/.test(file.type) ? 'image/jpeg' : 'image/png', .92)); if (!blob) throw new Error('blob');
    const t = Date.now(), id = 'design:' + t + Math.random().toString(36).slice(2, 6), d = { id, t, name: file.name.replace(/\.[^.]+$/, '').slice(0, 40), blob }; own.unshift({ ...d, url: URL.createObjectURL(blob) }); ui.stencils(); ui.close(); await setStencil(id); try { await store.put(id, d); } catch (e) { console.warn(e); ui.toast('Puedes usarlo ahora, pero no se pudo guardar en este navegador'); }
  } catch (e) { console.warn(e); ui.toast('No se pudo abrir esa imagen'); } finally { URL.revokeObjectURL(u); }
}
async function dropDesign(id) { const i = own.findIndex(d => d.id === id); if (i < 0) return; if (stencil?.f === id) setStencil(null); const [d] = own.splice(i, 1); URL.revokeObjectURL(d.url); ui.stencils(); await store.put(id, null); }
async function setStencil(f) { if (!f) { stencil = null; ghost.visible = false; ui.tools(); return; } sp.p.erase = false; cut.stop(); const t = await world.tl.loadAsync(own.find(d => d.id === f)?.url || new URL('../designs/' + f, import.meta.url).href); t.generateMipmaps = true; t.anisotropy = 8; stencil = { f, t, h: f.startsWith('piece') ? 2.1 : f.startsWith('ava') ? .9 : 1.4, a: 0, r: t.image.width / t.image.height }; ghost.material.map = t; ghost.material.needsUpdate = true; ghost.material.opacity = prefs.stOp * .85; ui.tools(); ui.toast(touch ? 'Apunta y toca «Pegar» · pellizca para el tamaño' : 'Clic para pintarla · rueda: tamaño · Mayús + rueda: girar · Alt + rueda: opacidad · Esc: salir'); }
function putStencil() { if (!hit?.s) return; const s = hit.s, h = stencil.h * s.ppm; sp.stamp(s, stencil.t, hit.x, hit.y, h * stencil.r, h, stencil.a, prefs.stOp); sound.click(); }
const ghost = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: .55, depthWrite: false })); ghost.visible = false; ghost.renderOrder = 6;
function ghostPose() { const s = hit?.s; ghost.visible = !!(stencil && s); if (!ghost.visible) return; ghost.position.copy(hit.p).addScaledVector(s.n, .03); ghost.quaternion.setFromRotationMatrix(M.makeBasis(s.u, s.v, s.n)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), stencil.a)); ghost.scale.set(stencil.h * stencil.r, stencil.h, 1); }

// ── Guardado automático y foto ────────────────────────────────────────────
// mientras se pinta, lo que falta por guardar espera su turno
const calm = async () => { while (state === 'play' && !document.hidden && (sp.on || sp.flick || sp.drips.length)) await new Promise(r => setTimeout(r, 150)); };
let saveT = 0, saving = Promise.resolve(); const saveAll = () => saving = saving.then(saveNow, saveNow); sp.onchange = () => { clearTimeout(saveT); saveT = setTimeout(saveAll, 2500); ui.tools(); };
async function saveNow() { if (sp.on || sp.flick || sp.drips.length) { saveT = setTimeout(saveAll, 1500); return; } const id = world.id, w = world.surfaces; for (const s of w) if (s.dirty && s.rt) { s.dirty = false; try { const d = sp.area(s); d ? await store.saveWall(id + ':' + s.id, d, async (i, y, h) => { await calm(); if (world.surfaces !== w || !s.rt) throw new Error('otra escena'); return sp.strip(s, d, i, y, h); }) : await store.save(id + ':' + s.id, null); if (world.surfaces !== w) return; } catch (e) { if (world.surfaces !== w) return; console.warn(e); s.dirty = true; ui.toast('No se pudo guardar en este navegador'); return; } }
  await tiles(world.atlas, id, 1e9); ui.saved(); }
// baldosas pintadas: se leen y guardan por tandas; las que se apartaron a memoria van primero
let tB = null; async function tiles(A, id, max) {
  while (tB) await tB; let end; tB = new Promise(r => { end = r; }); try {
    for (let l; max > 0 && (l = [...A.pend].slice(0, 24)).length; max -= 24) await Promise.all(l.map(async k => { A.pend.delete(k); const t = A.tiles.get(k) || A.cold.get(k); if (!A.ram.has(k)) return; await store.save(id + ':%' + k, A.ram.get(k)); if (!t?.ref && !A.pend.has(k)) A.ram.delete(k); }));
    for (let n = 0; n < max && A.rt; n += 16) { const L = [...A.dirty].map(k => A.tiles.get(k)).filter(t => t && !t.mini && !t.part && t.x >= 0).sort((a, b) => A.dist(b) - A.dist(a)).slice(0, 16); if (!L.length) break; await calm(); if (world.atlas !== A) break; const G = L.filter(t => A.tiles.get(t.k) === t && !t.mini && !t.part && t.x >= 0); G.forEach(t => A.dirty.delete(t.k)); if (!G.length) continue; const D = await store.saveTiles(G.map(t => id + ':%' + t.k), await sp.readTiles(A, G)); if (world.atlas !== A) break; D.forEach((d, i) => { const t = G[i]; if (!d && !t.ref && !A.dirty.has(t.k)) A.drop(t); }); }
  } catch (e) { console.warn(e); } tB = null; end();
}
// si el atlas va justo de sitio, se guarda sobre la marcha: solo lo guardado puede apartarse
let drB = false; async function drain() { const A = world.atlas; if (drB || !A || !(A.pend.size || (A.low && A.dirty.size))) return; drB = true; await tiles(A, world.id, 48); drB = false; }
function hook(A) { const id = world.id; A.light = light; A.lift = L => sp.readNow(A, L); A.fill = (t, d) => sp.fillTile(A, t, d); A.load = async t => { try { const d = await store.load(id + ':%' + t.k); if (world.atlas !== A || !t.part) return; if (d && d.w === A.tile && t.x >= 0) sp.fillTile(A, t, d, true); } catch (e) { console.warn(e); } t.part = false; A.dirty.add(t.k); clearTimeout(saveT); saveT = setTimeout(saveAll, 2500); }; }
async function restore() { for (const s of world.surfaces) { try { const d = await store.load(world.id + ':' + s.id); if (d) sp.write(s, d); } catch (e) { console.warn(e); } } const A = world.atlas, id = world.id; hook(A); A.eye.set(...world.cfg.spawn.pos); try { const ks = (await store.keys(id + ':%')).map(q => { const [a, ...c] = q.slice(id.length + 2).split(',').map(Number), t = { k: a + ',' + c.join(), a, c, x: -1, y: -1, ref: 0 }; return [A.dist(t), q, t]; }).sort((x, y) => x[0] - y[0]);
    // lo más cercano entra ya; el resto espera y aparece al acercarse
    for (const [, , t] of ks.slice(1100)) A.cold.set(t.k, t); for (let i = 0; i < Math.min(1100, ks.length); i += 64) for (const d of await store.loadSome(ks.slice(i, Math.min(1100, i + 64)).map(q => q[1]))) if (d) sp.writeTile(A, d, light);
    old(A, id, await store.loadAll(id + ':#')); } catch (e) { console.warn(e); } A.dirty.clear(); }
const light = (t, c) => world.light(t, c);
// pintura guardada con la rejilla antigua de 1 m: se parte en cuatro y se vuelve a guardar por detrás
async function old(A, id, list) {
  const jobs = []; for (const d of list) { const parts = [], n = d.w / 2, g = d.w / 32, [i, j] = PLANE[d.a]; for (let k = 0; k < 4; k++) { const x0 = g / 2 + (k & 1) * (n - g), y0 = g / 2 + (k >> 1) * (n - g), c = [...d.c]; c[i] = c[i] * 2 + (k & 1); c[j] = c[j] * 2 + (k >> 1); let any = false; const data = d.data.map((b, z) => { const o = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) { const f = ((y0 + y) * d.w + x0) * 4; o.set(b.subarray(f, f + n * 4), y * n * 4); } if (!z) for (let q = 3; q < o.length; q += 4) if (o[q]) { any = true; break; } return o; }); if (any) { const q = { a: d.a, c, w: n, h: n, data }; parts.push(q); if (!A.tiles.has(d.a + ',' + c.join())) sp.writeTile(A, q, light); } } jobs.push([d, parts]); }
  for (const [d, parts] of jobs) { try { for (const q of parts) { const k = id + ':%' + q.a + ',' + q.c.join(); if (!await store.has(k)) await store.save(k, q); } await store.save(id + ':#' + d.a + ',' + d.c.join(), null); } catch (e) { console.warn(e); return; } }
}
// lo que se guardó en pequeño por estar lejos vuelve entero al acercarse
let revT = 0, revB = false; async function revive(dt) { const A = world.atlas; if (!A || revB || (revT += dt) < .35) return; revT = 0; const l = A.near(); if (!l.length) return; revB = true; try { for (const t of l) { const d = A.ram.get(t.k) || await store.load(world.id + ':%' + t.k); if (world.atlas !== A) break; if (d && (t.mini || t.x < 0)) sp.writeTile(A, d, light); } } catch (e) { console.warn(e); } revB = false; }
// ── La cámara del celular ─────────────────────────────────────────────────
// en una foto no salen la mano, la mira ni las guías
function bare(fn) { const l = [rig.group, cone, ghost, cut.cards.ghost], v = l.map(o => o.visible), K = world.env.uAimK.value, k = [K.x, K.y]; l.forEach(o => { o.visible = false; }); K.set(0, 0); try { return fn(); } finally { l.forEach((o, i) => { o.visible = v[i]; }); K.set(...k); } }
// otra óptica por un momento: ángulo, luz, flash, ojo de pez y desenfoque de retrato
function optic(o, asp, fn) {
  const u = post.m.fin.uniforms, d = post.m.dof.uniforms, was = [camera.fov, camera.aspect, u.uExp.value, d.uA.value, d.uBr.value, post.on.dof, post.focus]; camera.aspect = asp; camera.fov = Math.atan(o.fe ? Math.tan(o.fe) / Math.min(1, asp) : o.tan) * 360 / Math.PI; camera.updateProjectionMatrix(); u.uExp.value *= 2 ** (o.ev || 0); u.uFe.value = o.fe || 0; u.uCr.value.set(...o.crop); u.uFl.value = o.fl || 0; if (o.fe) post.on.dof = false; if (o.f) post.focus = o.f; if (o.bl) { post.on.dof = true; d.uA.value = 3; d.uBr.value = o.bl; }
  try { return fn(); } finally { [camera.fov, camera.aspect, u.uExp.value, d.uA.value, d.uBr.value, post.on.dof, post.focus] = was; u.uFe.value = u.uFl.value = 0; u.uCr.value.set(.5, .5); camera.updateProjectionMatrix(); }
}
// la foto, a tamaño completo y con los píxeles de arriba abajo
function snap(W, H, o) {
  const out = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }), k = [post.cw, post.ch, post.pr, post.scale, post.on.motion]; post.scale = 1; post.on.motion = false; post.size(W, H, o.ss || 1); post.out = out;
  try { bare(() => optic(o, W / H, () => post.render(world.scene, camera, 1))); } finally { post.out = null; [post.cw, post.ch, post.pr, post.scale, post.on.motion] = k; post.alloc(); }
  const b = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(out, 0, 0, W, H, b); out.dispose(); const n = W * 4, t = new Uint8Array(n); for (let y = 0; y < H >> 1; y++) { const p = y * n, q = (H - 1 - y) * n; t.set(b.subarray(p, p + n)); b.copyWithin(p, q, q + n); b.set(t, q); } return b;
}
// distancia a lo que hay en un punto del visor (de -1 a 1)
const depth = (x, y, t, r) => { const d = new THREE.Vector3(x * t * r, y * t, -1).normalize().applyQuaternion(camera.quaternion), q = clear(camera.position, d, 40); return q >= 9 && q === 9 ? 0 : q; };

// ── Escenarios ────────────────────────────────────────────────────────────
world.onbounce = v => sound.bounce(v);
let busy = false, queued = null;
function warm() { try { const h = aim(innerWidth / 2, innerHeight / 2), L = new Lens(camera.position, ray.ray.direction, h?.d || 2, new THREE.Vector3(Math.cos(me.yaw), 0, -Math.sin(me.yaw)), PPM); L.hit = h; sp.prep(L); } catch (e) { console.warn(e); } }
async function go(id, first) {
  if (busy) { queued = id; return; } busy = true; bin = null; sound.load(); const lite = navigator.connection?.saveData; if (!lite) loadTools(import.meta.url).catch(() => {}); ui.close(); const was = state; state = 'loading'; setStencil(null); down = false; ui.loading(SCENES[id], !first); if (world.scene) { await new Promise(r => setTimeout(r, 190)); clearTimeout(saveT); if (sp.on) sp.commit(); sp.drips = []; await saveAll(); } cut.clear(); sp.reset(); world.scene?.remove(rig.group, cone, ghost, cut.cards.ghost);
  try { await world.load(id, p => ui.progress(p)); } catch (e) { console.error(e); busy = false; ui.fail(() => go(id, first)); return; }
  world.scene.add(rig.group, cone, ghost, cut.cards.ghost); rig.env(world.envH?.texture || world.scene.environment, world.cfg.can ?? 2); await restore(); place(world.cfg.spawn); const c = world.cfg, f = post.m.fin.uniforms; f.uExp.value = c.exp; f.uTint.value.set(...c.tint); f.uBK.value = c.bloom; f.uVig.value = c.vig; post.m.dof.uniforms.uA.value = c.focus; post.first = true; prefs.scene = id; savePrefs(); rig.group.visible = true; cone.visible = false; walk(.016); await renderer.compileAsync(world.scene, camera); warm(); if (kitOK) await prep(); else if (!lite) await Promise.race([kit().catch(e => console.warn(e)), new Promise(r => setTimeout(r, 2500))]); await debut(); if (first && cur.color) { studio.can.userData.set(cur.line, cur.color, cur.cap); studio.warm(); } ui.phone.warm(); ui.scene(); ui.tools(); if (first) await ui.prime(); post.first = true; post.render(world.scene, camera, 0); await settle(renderer); sound.ambient(c.sound); busy = false; state = first && !entered ? 'ready' : 'play'; if (state === 'play') approach(); ui.ready(state === 'ready'); ui.scene(); last = performance.now(); if (!ready) { ready = true; requestAnimationFrame(loop); } if (queued && queued !== id) { const q = queued; queued = null; go(q, first); } queued = null;
}
// en handstyle se empieza a un brazo del muro
function approach() { if (view() !== 'hand') return; const h = aim(innerWidth / 2, innerHeight / 2); if (h && Math.abs(h.n.y) < .5) face(h.s, h.p, .85); }
let entered = false, ready = false, last = 0; function enter() { if (state !== 'ready') return; entered = true; state = 'play'; approach(); lock(); sound.start(); doShake(.75); ui.enter(); }
const clearWall = () => { const s = hit?.s || world.surfaces[0]; if (s.free) { if (!sp.clearNear(world.atlas, hit.p, 1.8)) return ui.toast('Aquí no hay pintura'); } else { if (!s.rt || !s.box) return ui.toast('Este muro ya está limpio'); sp.clearSurface(s); } ui.toast(s.name + ' limpio · Ctrl+Z para recuperarlo'); };

let foc = 2;
function loop(now) {
  requestAnimationFrame(loop); if (document.hidden || state === 'loading') return; const dt = Math.min(.05, (now - last) / 1000); govern((now - last) / 1000); last = now; renderer.info.reset(); walk(dt); world.atlas.eye.copy(me.p); revive(dt); drain(); if (state === 'play') strokes(dt); hand(dt); ghostPose(); cut.update(dt, now / 1000, hit); world.update(now / 1000, camera);
  { const T = sp.cap.nib || sp.cap.jet, L = sp.surf; sound.work(sp.on && (sp.fall ?? 1) > .1, { k: T ? sp.cap.id : null, erase: sp.p.erase, d: sp.live.d, w: sp.live.r * 2, v: sp.live.v, p: sp.open || 0, mat: (L?.hit || hit)?.mat, dt }); } if (state === 'ready') { me.yaw += Math.sin(now * .0002) * .00006; } foc += ((hit?.d || 3) - foc) * (1 - Math.exp(-dt * 7)); post.focus = foc; const draw = () => post.render(world.scene, camera, now / 1000); if (ui.phone.cam.on && state === 'play') ui.phone.cam.frame(now / 1000, dt, draw, (o, fn) => bare(() => o ? optic(o, camera.aspect, fn) : fn())); else draw(); ui.frame(dt, ms);
}
const cut = new Cut({ renderer, world, sp, sound, prefs, savePrefs, touch, keys, ray, ui: () => ui, toast: t => ui.toast(t), color: () => sp.paint.rgb, near: p => p.distanceTo(camera.position) < 6.5, from: () => new THREE.Vector3(-.16, -.24, -.42).applyQuaternion(camera.quaternion).add(camera.position), enter: () => { if (stencil) setStencil(null); if (sp.p.erase) setErase(false); ui.close(); ui.tools(); } });
const studio = new CanStudio(renderer), lab = new Lab(renderer); studio.hold = () => sp.on; renderer.debug.checkShaderErrors = /[?&]debug/.test(location.search);
// deja la escena entera como al llegar. Lo borrado se aparta mientras no se cambie de escena, para poder recuperarlo
let bin = null; const hush = async () => { busy = true; state = 'loading'; sp.commit(); sp.drips = []; sp.commit(); clearTimeout(saveT); await saveAll(); while (revB || tB) await new Promise(r => setTimeout(r, 15)); };
const wake = () => { busy = false; state = 'play'; last = performance.now(); ui.tools(); if (queued) { const q = queued; queued = null; go(q); } };
async function clearAll() {
  if (busy || state !== 'play') return; const id = world.id, A = world.atlas; if (!cut.cards.live.length && !A.tiles.size && !A.cold.size && !world.surfaces.some(s => s.rt && s.box)) return ui.toast('La escena ya está limpia');
  await hush(); try {
    const all = await store.grab(id + ':'); await store.wipe(id + ':'); cut.clear(); sp.reset(); const c = renderer.getRenderTarget();
    for (const s of world.surfaces) if (s.rt) { renderer.setRenderTarget(s.rt); renderer.setClearColor(0, 0); renderer.clear(); s.box = null; s.dirty = false; s.uniforms.uPOn.value = 0; } renderer.setRenderTarget(c);
    for (const t of [...A.tiles.values(), ...A.cold.values()]) { t.part = false; A.drop(t); t.x = t.y = -1; } A.dirty.clear(); A.pend.clear(); A.ram.clear(); bin = { id, all }; ui.toast('Escena limpia · Ctrl+Z para recuperarla');
  } catch (e) { console.warn(e); ui.toast('No se pudo limpiar la escena'); } wake();
}
async function unclear() { if (busy || state !== 'play') return; const b = bin; bin = null; await hush(); try { await store.give(b.all); await restore(); ui.toast('Pintura recuperada'); } catch (e) { console.warn(e); bin = b; ui.toast('No se pudo recuperar'); } wake(); }
const app = { thumb, tc, stage: canvas, turn, snap, depth, tools: kit, TOOLS, setTag, setPress, get shots() { return shots; }, isTool, ink, cut, rig, ptr, lab, CAPS, black, setView, lock, unlock, view, get locked() { return locked; }, get noLock() { return noLock; }, prefs, sp, cur, world, post, sound, studio, SCENES, touch, stick, DIST, setDist, setColor, setCap, setErase, setAngle, setStOp, addDesign, dropDesign, get own() { return own; }, get painting() { return down; }, setStencil, undo, redo, photo: () => ui.open('cam'), go, enter, clearWall, clearAll, get bin() { return bin?.id === world.id && !sp.lost; }, doShake, face, savePrefs, applyQ, resize, get level() { return level; }, get stencil() { return stencil; }, get state() { return state; }, fx: fxOver, setFx(k, v) { fxOver[k] = v; prefs.fx = fxOver; applyQ(); savePrefs(); }, pull(v) { tc.pull = v; if (down) pullBtn = v; }, me, camera, aim };
const ui = new UI(app); loadOwn(); addEventListener('resize', resize); addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer?.files?.[0]; if (state !== 'play' || !f) return; if (ui.panel === 'cut' || ui.panel === 'taller') ui.shop(f); else addDesign(f); }); addEventListener('pagehide', () => { savePrefs(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && ready) saveAll(); last = performance.now(); });
const tagged = prefs.tag; setCap(CAPS.find(c => c.id === prefs.cap) || CAPS[4], true); setColor(LINES.find(l => l.id === prefs.line) || LINES[0], prefs.color || BLACK, true); applyQ(); if (tagged) setTag(true, true);
fontsReady().then(() => { studio.clear(); can.userData.refresh(); can.userData.set(cur.line, cur.color, cur.cap); ui.card(); ui.current(); });
if (/[?&]debug/.test(location.search)) window.WOP = Object.assign(app, { THREE, renderer, strokes, walk, hand, saveAll, revive, get hit() { return hit; }, ptr, keys, play });
// el escenario se carga cuando se elige en el menú (menu.js)
function play(id) { return go(SCENES[id] ? id : 'metro', true); }
export { app, play };
