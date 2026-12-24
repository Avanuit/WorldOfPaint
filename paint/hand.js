// La mano con la lata, siempre a la vista. En reposo va abajo a la derecha, como en primera persona;
// al pintar viaja al muro sin saltos y, cuando dejas de pintar, se queda un instante cerca y vuelve.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { NOZZLE } from './can.js';

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, sm = THREE.MathUtils.smoothstep, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), soft = t => t * t * t * (t * (t * 6 - 15) + 10), damp = (k, dt) => 1 - Math.exp(-k * dt);
const REST = V(.215, -.245, -.475), READY = V(.158, -.196, -.47), LOW = V(.235, -.335, -.47);
// Cuatro agarres, todos de la misma mano con sus huesos: dónde queda la muñeca y hacia dónde sale el brazo. Con una herramienta,
// Y apunta al muro y Z hacia arriba; FLIP pasa de los ejes de la lata a los suyos
const TR = { rest: V(.165, -.185, -.40), ready: V(.13, -.155, -.41), low: V(.2, -.31, -.42) }, GRIP = {
  lata: { wrist: V(-.0413, .0684, -.0919), arm: V(-.4417, -.5822, -.6826), rest: REST, ready: READY, low: LOW },
  lapiz: { wrist: V(.0270, -.1104, -.0651), arm: V(.3391, -.7978, -.4986), ...TR },
  palo: { wrist: V(.0614, -.0292, -.0662), arm: V(.4511, -.7018, -.5514), rest: V(.27, -.215, -.40), ready: V(.25, -.205, -.40), low: V(.30, -.40, -.40) },
  manguera: { wrist: V(.0620, -.0342, -.0630), arm: V(.4511, -.7018, -.5514), ...TR }
};
const FLIP = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(-1, 0, 0), V(0, 0, 1), V(0, 1, 0))), tilt = (x, z) => FLIP.clone().multiply(Q().setFromEuler(new THREE.Euler(x, 0, z, 'XYZ')));
// la rueda estira el brazo hacia el muro o lo recoge hacia el cuerpo
const OUTR = V(.03, -.02, -.26), INNR = V(.018, -.035, .11);
const IN = .16, OUT = .46, LINGER = .28, REACH = 1.12;   // segundos hasta el muro, de vuelta y de espera · alcance del brazo

export class Hand {
  constructor(can, base) {
    this.can = can; this.base = base; this.hs = 1; this.p = 0; this.g = 0; this.wait = 0; this.k = 0; this.low = 0; this.sway = V(); this.swv = V(); this.breath = 0; this.ext = 0; this.exv = 0; this.press = 0; this.shake = 0; this.dip = null; this.scale = 1; this.wp = V(); this.wq = Q(); this.has = false; this.nozzle = V(); this.group = new THREE.Group(); this.group.add(can);
    const U = this.U = { uP: { value: V() } }; this.mat = new THREE.MeshPhysicalMaterial({ color: 0x191919, roughness: .47, clearcoat: .22, clearcoatRoughness: .35 });
    this.mat.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 ao;uniform vec3 uP;varying float vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=ao.x;transformed+=uP*ao.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vO;').replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=vO;reflectedLight.indirectSpecular*=mix(vO*vO,1.,.12);reflectedLight.directDiffuse*=mix(vO,1.,.4);'); };
    this.loads = {}; this.grip = 'lata'; this.load('lata').then(g => { can.add(g); this.onload?.(); });
    this.cloths = []; this.sleeve = this.makeSleeve(); this.group.add(this.sleeve); this.obj = can; this.tl = null; this.two = 0;
  }
  // cambia la lata por una herramienta (o vuelve a la lata con null)
  hold(obj, t) {
    if (this.obj !== obj) { this.group.remove(this.obj); this.group.add(obj); this.obj = obj; this.has = false; } this.tl = t; if (!t) { this.grip = 'lata'; return; } const f = !!t.flat, palo = t.id === 'rodillo'; this.grip = palo ? 'palo' : t.jet ? 'manguera' : 'lapiz'; this.hs = this.grip === 'lapiz' ? clamp(t.r / .0135, .88, 1.14) : 1; this.tq = tilt(t.jet ? .30 : palo ? .34 : .62, t.jet ? .2 : palo ? 0 : f ? .06 : .42); this.tr0 = tilt(palo ? .86 : .62, palo ? .66 : .5);
    this.holder ||= new THREE.Group(); obj.add(this.holder); this.holder.scale.setScalar(this.hs); const k = this.grip; this.load(k).then(g => { if (this.grip !== k) return; this.holder.clear(); this.holder.add(g); });
    if (palo && !this.left) { this.left = new THREE.Group(); this.left.matrixAutoUpdate = false; this.sleeveL = this.makeSleeve(); this.left.visible = this.sleeveL.visible = false; this.group.add(this.left, this.sleeveL); if (this.envs) this.env(...this.envs); this.load('palo').then(g => this.left.add(g.clone())); }
  }
  load(k) { return this.loads[k] ||= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(new URL(`assets/mano-${k}.glb?v=1`, this.base).href).then(g => { g.scene.traverse(o => { if (!o.isMesh) return; o.geometry.setAttribute('ao', o.geometry.attributes.color); o.geometry.deleteAttribute('color'); o.material = this.mat; if (k === 'lata') this.unit = 1 / o.scale.y; }); return g.scene; }).catch(e => { console.warn('mano', k, e); return new THREE.Group(); }); }
  // manga: un tubo que va de la muñeca al hombro (fuera de cuadro) y se dobla con el brazo
  makeSleeve() {
    const g = new THREE.PlaneGeometry(1, 1, 56, 84), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, (p.getX(i) + .5) * Math.PI * 2, p.getY(i) + .5, 0); const u = { A: { value: V() }, B: { value: V() }, C: { value: V() }, R: { value: V(1, 0, 0) }, Z: { value: new THREE.Vector3(1, .7, 0) } }, m = new THREE.MeshStandardMaterial({ color: 0x434140, roughness: .95, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform vec3 A,B,C,R,Z;varying vec3 vS;vec3 fs(float a,float t){vec3 c=mix(mix(A,B,t),mix(B,C,t),t),T=normalize(mix(B-A,C-B,t)),N=normalize(cross(R,T)),K=cross(T,N);float L=t*Z.y,q=smoothstep(.046,.062,L),r=mix(.0292,.0425+.02*smoothstep(.06,.42,L),q);
  r+=.0062*exp(-pow((L-.076)/.017,2.))+q*(.0030*sin(L*92.+sin(a*2.+1.)*1.7+sin(L*29.)*1.3)*(.6+.4*sin(a+1.7))+.0022*sin(a*3.+L*41.)*sin(L*23.+a));return c+(cos(a)*N+sin(a)*K)*r*Z.x;}`).replace('#include <beginnormal_vertex>', 'vec3 f0=fs(position.x,position.y),f1=fs(position.x+.05,position.y),f2=fs(position.x,position.y+.006);vec3 objectNormal=normalize(cross(f1-f0,f2-f0));').replace('#include <begin_vertex>', 'vec3 transformed=f0;vS=vec3(position.x,position.y*Z.y,position.y);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 Z;varying vec3 vS;float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}`)
        .replace('#include <map_fragment>', `float en=Z.z*smoothstep(.3,.95,vS.z);if(en>.001&&hs(floor(gl_FragCoord.xy))<en)discard;float cf=1.-smoothstep(.046,.052,vS.y),rb=.5+.5*cos(vS.x*38.),wv=ns(vec2(vS.x*150.,vS.y*2600.))*.5+ns(vec2(vS.x*40.,vS.y*420.))*.5;diffuseColor.rgb*=(.74+.5*wv)*mix(1.,.45+.6*rb,cf)*(gl_FrontFacing?1.:.25);diffuseColor.rgb*=1.-.55*exp(-pow((vS.y-.055)/.0045,2.));diffuseColor.rgb*=smoothstep(-.004,.02,vS.y)*.6+.4;`);
    }; this.cloths.push(m); const o = new THREE.Mesh(g, m); o.userData.S = u; o.frustumCulled = false; o.matrixAutoUpdate = false; return o;
  }
  env(t, k) { this.envs = [t, k]; for (const m of this.mats || []) { m.envMap = t; m.envMapIntensity = k; m.needsUpdate = true; } const f = m => { m.envMap = t; m.envMapIntensity = k; m.needsUpdate = true; }; this.can.traverse(o => { if (o.isMesh && o.material !== this.mat) f(o.material); }); f(this.mat); this.cloths.forEach(f); this.mat.envMapIntensity = k * 1.15; for (const c of this.cloths) c.envMapIntensity = k * .8; }
  // cambio de lata: baja, cambia la etiqueta fuera de cuadro y sube
  swap(fn) { if (this.p > .4 || !this.group.visible) return fn(); if (this.dip && !this.dip.done) { this.dip.fn = fn; return; } this.dip = { t: this.dip ? Math.max(0, .34 - this.dip.t) * .5 : 0, fn, done: false }; }
  // la rueda en el tope: el brazo ya no da más y rebota un poco
  bump(d) { this.exv = clamp(this.exv + d * 2.2, -4, 4); }
  // s: cam, act, w/n/up/d (blanco en el muro), D (distancia al muro), low, vel, yaw, pitch, bob, move, aspect, clear(origen, dirección, lejos)
  update(dt, s) {
    const K = GRIP[this.grip], cam = s.cam, inv = this.iq ||= Q(), pos = this.a ||= V(), q = this.b ||= Q(), e = this.e ||= new THREE.Euler(0, 0, 0, 'YXZ');
    // viaje mano ↔ muro
    if (s.act) this.wait = LINGER; else this.wait = Math.max(0, this.wait - dt); const go = (s.act || (this.wait > 0 && this.p > .5)) && s.w; this.p = clamp(this.p + (go ? dt / IN : -dt / OUT), 0, 1); const g = this.g = soft(this.p);
    // postura de reposo, en el espacio de la cámara
    this.k += ((s.D < 2.7 && !s.low ? 1 : 0) - this.k) * damp(5, dt); this.low += ((s.low ? 1 : 0) - this.low) * damp(9, dt); pos.copy(K.rest).lerp(K.ready, this.k).lerp(K.low, this.low); { const h = Math.min(dt, .033) / 2; for (let i = 0; i < 2; i++) { this.exv += (((s.ext || 0) - this.ext) * 210 - this.exv * 21) * h; this.ext += this.exv * h; } } const ex = this.ext * (1 - this.low); pos.addScaledVector(ex > 0 ? OUTR : INNR, Math.abs(ex)); const nx = Math.min(1, s.aspect * .78); pos.x *= nx; if (nx < .8) pos.z *= 1.12; if (s.corto) pos.y += .05;
    let dy = s.yaw - (this.yaw ?? s.yaw); dy -= Math.PI * 2 * Math.round(dy / Math.PI / 2); const dp = s.pitch - (this.pitch ?? s.pitch); this.yaw = s.yaw; this.pitch = s.pitch; const h = Math.min(dt, .033), tx = clamp(dy / Math.max(dt, .004) * .014, -.05, .05), ty = clamp(dp / Math.max(dt, .004) * -.012, -.04, .04);   // la mano llega un poco tarde al girar
    this.swv.x += ((tx - this.sway.x) * 190 - this.swv.x * 21) * h; this.swv.y += ((ty - this.sway.y) * 190 - this.swv.y * 21) * h; this.sway.x += this.swv.x * h; this.sway.y += this.swv.y * h; this.breath += dt;
    const mv = Math.min(1, s.move), b = s.bob; pos.x += this.sway.x + Math.cos(b * .5) * .009 * mv + Math.sin(this.breath * .9) * .0012; pos.y += this.sway.y - Math.abs(Math.sin(b * .5)) * .011 * mv + Math.sin(this.breath * 1.5) * .0022;
    let roll = .13 - ex * .07 - this.sway.x * 2.2 + Math.cos(b * .5) * .02 * mv, pit = -.05 - ex * .05 + this.sway.y * 2 - this.low * .5, ya = Math.PI + clamp(Math.atan2(pos.x, Math.max(.7, s.D)) * .85, 0, .42) + .06;
    if (this.shake > 0) { this.shake -= dt; const u = this.shk - this.shake, f = Math.min(1, Math.max(0, this.shake) * 8, u * 10), w = Math.sin(u * 6.2832 * (this.hz || 3)) * f; pos.y += w * .058 + .035 * f; pos.x -= .035 * f; pos.z -= .02 * f; roll += .30 * f + w * .10; pit += w * .20; }   // sacude desde la muñeca y el codo
    if (this.dip) { const d = this.dip; d.t += dt; if (d.t > .15 && !d.done) { d.done = true; d.fn(); } const u = d.t < .15 ? sm(d.t, 0, .15) : 1 - sm(d.t, .15, .4); pos.y -= u * .3; roll -= u * .5; pit -= u * .5; if (d.t > .4) this.dip = null; }
    // si el muro está muy cerca, se recoge hacia el ojo: se ve igual, pero no lo atraviesa
    const L = pos.length(), dir = (this.dr ||= V()).copy(pos).divideScalar(L).applyQuaternion(cam.quaternion), free = Math.min(s.D * .97, s.clear ? s.clear(cam.position, dir, .8) : 9), kz = clamp((free - .03) / (L + .075), .16, 1); this.kz = kz < (this.kz ?? 1) ? kz : lerp(this.kz ?? 1, kz, damp(8, dt)); pos.multiplyScalar(this.kz);
    e.set(pit, ya, roll); q.setFromEuler(e).premultiply(cam.quaternion); if (this.tl) q.multiply(this.tr0); pos.applyQuaternion(cam.quaternion).add(cam.position);
    // postura en el muro
    if (s.w) {
      const M = this.M ||= new THREE.Matrix4(), t = this.t ||= V(), z = this.z ||= V(), o = this.o ||= V(), nib = this.tl?.nib, d = nib ? s.d : Math.max(.018, s.d), side = nib ? 0 : Math.min(.06, d * .34); o.set(.62, -.78, 0).applyQuaternion(cam.quaternion); o.addScaledVector(s.n, -o.dot(s.n)).multiplyScalar(side); t.copy(s.w).addScaledVector(s.n, d).add(o);   // la boquilla queda algo abajo y a la derecha: deja ver el trazo
      const R = s.reach ?? REACH, l = t.distanceTo(cam.position); if (l > R) t.sub(cam.position).multiplyScalar((R + (1 - Math.exp(-(l - R) * .25)) * .35) / l).add(cam.position); z.copy(t).sub(s.w).normalize(); if (nib || z.dot(s.n) < .2) z.copy(s.n);
      M.lookAt(z, o.set(0, 0, 0), s.up); const wq = (this.q2 ||= Q()).setFromRotationMatrix(M); wq.multiply(inv.setFromAxisAngle(o.set(0, 1, 0), Math.PI)); const vx = s.vel[0], vy = s.vel[1]; this.tr = (this.tr || 0) + ((s.act ? clamp(-vx * .09, -.4, .4) : 0) + .14 - (this.tr || 0)) * damp(12, dt); this.tp = (this.tp || 0) + ((s.act ? clamp(vy * .06, -.3, .3) : 0) - (this.tp || 0)) * damp(12, dt); wq.multiply(inv.setFromEuler(e.set(this.tp * (nib ? .6 : 1), 0, this.tr * (this.tl?.flat ? 0 : nib ? .5 : 1)))); if (this.tl) wq.multiply(this.tq); const palo = this.grip === 'palo'; if (palo) this.hinge(wq, s);
      const nz = (this.tl ? z.copy(this.obj.userData.tip) : z.copy(NOZZLE)).applyQuaternion(wq); t.sub(nz); if (palo) t.addScaledVector(s.n, LANA).addScaledVector(nz.set(0, LANA, 0).applyQuaternion(wq), 1); if (!this.has || this.p < .02) { this.wp.copy(t); this.wq.copy(wq); this.has = true; } else { this.wp.lerp(t, s.act ? damp(nib ? 160 : 70, dt) : damp(20, dt)); this.wq.slerp(wq, damp(22, dt)); }
    } else if (this.p <= 0) this.has = false;
    if (g > 0 && this.has) { pos.lerp(this.wp, g); pos.addScaledVector(this.dr.copy(UPV).applyQuaternion(cam.quaternion), Math.sin(g * Math.PI) * .018); q.slerp(this.wq, g); }
    const sc = lerp(this.kz, 1, g), c = this.obj; c.position.copy(pos); c.quaternion.copy(q); c.scale.setScalar(sc); c.updateMatrixWorld(); this.press += ((s.act ? 1 : 0) - this.press) * damp(s.act ? 40 : 18, dt); this.U.uP.value.set(0, -(.0012 + .0026 * this.press) * (this.unit || 1), 0); c.userData.press?.(this.press); this.nozzle.copy(this.tl ? c.userData.tip : NOZZLE).applyMatrix4(c.matrixWorld); const hs = this.tl ? this.hs : 1;
    // brazos
    const zk = lerp(this.kz, 1, g); this.arm(this.sleeve, K, c.matrixWorld, c.quaternion, 1, hs, sc, zk, nx, cam); if (this.left) this.second(dt, s, c, sc, zk, nx, cam);
  }
  // el rodillo es una bisagra: el cilindro se queda pegado al muro y el palo cae hacia el cuerpo de quien pinta
  hinge(q, s) {
    const a = s.angle || 0, r = (this.h1 ||= V()).crossVectors(s.up, s.n).normalize(), u = (this.h2 ||= V()).copy(r).multiplyScalar(Math.cos(a)).addScaledVector(s.up, Math.sin(a)).normalize(), k = (this.h3 ||= V()).crossVectors(s.n, u), b = (this.h4 ||= V()).set(1, 0, 0).applyQuaternion(s.cam.quaternion).multiplyScalar(.24).add(s.cam.position).sub(s.w); b.y -= .36;
    const f = clamp(Math.atan2(b.dot(k), Math.max(.05, b.dot(s.n))), -1.12, 1.12), y = b.copy(s.n).multiplyScalar(-Math.cos(f)).addScaledVector(k, -Math.sin(f)); q.setFromRotationMatrix((this.hm ||= new THREE.Matrix4()).makeBasis(u, y, r.crossVectors(u, y))).multiply((this.hq ||= Q()).setFromAxisAngle(UPV, a));
  }
  // de la muñeca al hombro. lado: 1 derecho, -1 izquierdo
  arm(o, K, mw, q, side, hs, sc, zk, nx, cam) {
    const S = o.userData.S, A = S.A.value.copy(K.wrist).addScaledVector(K.arm, .034).multiplyScalar(hs).applyMatrix4(mw), D = this.dr.copy(K.arm); D.x *= side; D.applyQuaternion(q); const far = clamp((A.distanceTo(cam.position) - 2.7) / .5, 0, 1), sh = (this.sh ||= V()).set(.30 * side * Math.max(.6, nx), -.47, -.02).multiplyScalar(zk).applyQuaternion(cam.quaternion).add(cam.position), end = (this.en ||= V()).copy(A).addScaledVector(D, .34);
    sh.lerp(end, far); const len = A.distanceTo(sh); S.B.value.copy(A).addScaledVector(D, Math.min(.22, len * .42) * sc); S.C.value.copy(sh); S.R.value.set(1, 0, 0).applyQuaternion(q); S.Z.value.set(sc, len / sc * 1.04, far);
  }
  // la izquierda va más arriba en el palo. Si el brazo no da para tanto, resbala hacia la otra; con el celular en la mano, lo suelta
  second(dt, s, c, sc, zk, nx, cam) {
    const on = this.grip === 'palo' && !s.phone; this.two = clamp(this.two + (on ? dt / .32 : -dt / .22), 0, 1); const v = this.left.visible = this.sleeveL.visible = this.two > .01 && this.grip === 'palo'; if (!v) return;
    const Y = this.ly ||= V(), O = this.lo ||= V(), H = this.lh ||= V(), m = this.lm ||= new THREE.Matrix4(); Y.set(0, 1, 0).applyQuaternion(c.quaternion); H.set(-.30 * Math.max(.6, nx), -.47, -.02).multiplyScalar(zk).applyQuaternion(cam.quaternion).add(cam.position); O.copy(c.position).sub(H);
    const b = O.dot(Y), D = b * b - O.lengthSq() + .60 * .60, far = c.position.distanceTo(cam.position) > 2.2, y = far ? .27 : clamp(D > 0 ? -b + Math.sqrt(D) : -b, .115 * sc, .27 * sc); this.slide = this.slide == null ? y : lerp(this.slide, y, damp(14, dt));
    const e = 1 - soft(this.two), P = O.copy(c.position).addScaledVector(Y, this.slide); if (e > 0) { H.set(-.26, -.62, -.30).applyQuaternion(cam.quaternion).add(cam.position); P.lerp(H, e); } m.compose(P, c.quaternion, H.set(-sc, sc, sc)); this.left.matrix.copy(m); this.left.matrixWorldNeedsUpdate = true; this.arm(this.sleeveL, GRIP.palo, m, c.quaternion, -1, 1, sc, zk, nx, cam);
  }
}
const UPV = V(0, 1, 0), LANA = .0245;   // LANA: radio del rodillo
