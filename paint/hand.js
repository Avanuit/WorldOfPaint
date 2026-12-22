// La mano con la lata, siempre a la vista. En reposo va abajo a la derecha, como en primera persona;
// al pintar viaja al muro sin saltos y, cuando dejas de pintar, se queda un instante cerca y vuelve.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { NOZZLE } from './can.js';

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, sm = THREE.MathUtils.smoothstep, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), soft = t => t * t * t * (t * (t * 6 - 15) + 10), damp = (k, dt) => 1 - Math.exp(-k * dt);
const WRIST = V(-.0292, .086, -.0599), ARM = V(-.4395, -.5993, -.6692), REST = V(.215, -.245, -.475), READY = V(.158, -.196, -.47), LOW = V(.235, -.335, -.47);
const IN = .16, OUT = .46, LINGER = .28, REACH = 1.12;   // segundos hasta el muro, de vuelta y de espera · alcance del brazo

export class Hand {
  constructor(can, base) {
    this.can = can; this.p = 0; this.g = 0; this.wait = 0; this.k = 0; this.low = 0; this.sway = V(); this.swv = V(); this.breath = 0; this.press = 0; this.shake = 0; this.dip = null; this.scale = 1; this.wp = V(); this.wq = Q(); this.has = false; this.nozzle = V(); this.group = new THREE.Group(); this.group.add(can);
    const U = this.U = { uP: { value: V() } }; this.mat = new THREE.MeshPhysicalMaterial({ color: 0x15161a, roughness: .47, clearcoat: .22, clearcoatRoughness: .35 });
    this.mat.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 ao;uniform vec3 uP;varying float vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=ao.x;transformed+=uP*ao.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vO;').replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=vO;reflectedLight.indirectSpecular*=mix(vO*vO,1.,.12);reflectedLight.directDiffuse*=mix(vO,1.,.4);'); };
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(new URL('assets/hand.glb', base).href).then(g => { g.scene.traverse(o => { if (!o.isMesh) return; o.geometry.setAttribute('ao', o.geometry.attributes.color); o.geometry.deleteAttribute('color'); o.material = this.mat; this.unit = 1 / o.scale.y; }); this.glove = g.scene; can.add(g.scene); this.onload?.(); }).catch(e => console.warn('mano', e));
    this.sleeve = this.makeSleeve(); this.group.add(this.sleeve);
  }
  // manga: un tubo que va de la muñeca al hombro (fuera de cuadro) y se dobla con el brazo
  makeSleeve() {
    const g = new THREE.PlaneGeometry(1, 1, 56, 84), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, (p.getX(i) + .5) * Math.PI * 2, p.getY(i) + .5, 0); const u = this.S = { A: { value: V() }, B: { value: V() }, C: { value: V() }, R: { value: V(1, 0, 0) }, Z: { value: new THREE.Vector3(1, .7, 0) } }, m = this.cloth = new THREE.MeshStandardMaterial({ color: 0x3b3f47, roughness: .95, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform vec3 A,B,C,R,Z;varying vec3 vS;vec3 fs(float a,float t){vec3 c=mix(mix(A,B,t),mix(B,C,t),t),T=normalize(mix(B-A,C-B,t)),N=normalize(cross(R,T)),K=cross(T,N);float L=t*Z.y,q=smoothstep(.046,.062,L),r=mix(.0292,.0425+.02*smoothstep(.06,.42,L),q);
  r+=.0062*exp(-pow((L-.076)/.017,2.))+q*(.0030*sin(L*92.+sin(a*2.+1.)*1.7+sin(L*29.)*1.3)*(.6+.4*sin(a+1.7))+.0022*sin(a*3.+L*41.)*sin(L*23.+a));return c+(cos(a)*N+sin(a)*K)*r*Z.x;}`).replace('#include <beginnormal_vertex>', 'vec3 f0=fs(position.x,position.y),f1=fs(position.x+.05,position.y),f2=fs(position.x,position.y+.006);vec3 objectNormal=normalize(cross(f1-f0,f2-f0));').replace('#include <begin_vertex>', 'vec3 transformed=f0;vS=vec3(position.x,position.y*Z.y,position.y);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 Z;varying vec3 vS;float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}`)
        .replace('#include <map_fragment>', `float en=Z.z*smoothstep(.3,.95,vS.z);if(en>.001&&hs(floor(gl_FragCoord.xy))<en)discard;float cf=1.-smoothstep(.046,.052,vS.y),rb=.5+.5*cos(vS.x*38.),wv=ns(vec2(vS.x*150.,vS.y*2600.))*.5+ns(vec2(vS.x*40.,vS.y*420.))*.5;diffuseColor.rgb*=(.74+.5*wv)*mix(1.,.45+.6*rb,cf)*(gl_FrontFacing?1.:.25);diffuseColor.rgb*=1.-.55*exp(-pow((vS.y-.055)/.0045,2.));diffuseColor.rgb*=smoothstep(-.004,.02,vS.y)*.6+.4;`);
    }; const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; return o;
  }
  env(t, k) { this.envs = [t, k]; const f = m => { m.envMap = t; m.envMapIntensity = k; m.needsUpdate = true; }; this.can.traverse(o => { if (o.isMesh && o.material !== this.mat) f(o.material); }); f(this.mat); f(this.cloth); this.mat.envMapIntensity = k * 1.15; this.cloth.envMapIntensity = k * .8; }
  // cambio de lata: baja, cambia la etiqueta fuera de cuadro y sube
  swap(fn) { if (this.p > .4 || !this.group.visible) return fn(); if (this.dip && !this.dip.done) { this.dip.fn = fn; return; } this.dip = { t: this.dip ? Math.max(0, .34 - this.dip.t) * .5 : 0, fn, done: false }; }
  // s: cam, act, w/n/up/d (blanco en el muro), D (distancia al muro), low, vel, yaw, pitch, bob, move, aspect, clear(origen, dirección, lejos)
  update(dt, s) {
    const cam = s.cam, inv = this.iq ||= Q(), pos = this.a ||= V(), q = this.b ||= Q(), e = this.e ||= new THREE.Euler(0, 0, 0, 'YXZ');
    // viaje mano ↔ muro
    if (s.act) this.wait = LINGER; else this.wait = Math.max(0, this.wait - dt); const go = (s.act || (this.wait > 0 && this.p > .5)) && s.w; this.p = clamp(this.p + (go ? dt / IN : -dt / OUT), 0, 1); const g = this.g = soft(this.p);
    // postura de reposo, en el espacio de la cámara
    this.k += ((s.D < 2.7 && !s.low ? 1 : 0) - this.k) * damp(5, dt); this.low += ((s.low ? 1 : 0) - this.low) * damp(9, dt); pos.copy(REST).lerp(READY, this.k).lerp(LOW, this.low); const nx = Math.min(1, s.aspect * .78); pos.x *= nx; if (nx < .8) pos.z *= 1.12;
    let dy = s.yaw - (this.yaw ?? s.yaw); dy -= Math.PI * 2 * Math.round(dy / Math.PI / 2); const dp = s.pitch - (this.pitch ?? s.pitch); this.yaw = s.yaw; this.pitch = s.pitch; const h = Math.min(dt, .033), tx = clamp(dy / Math.max(dt, .004) * .014, -.05, .05), ty = clamp(dp / Math.max(dt, .004) * -.012, -.04, .04);   // la mano llega un poco tarde al girar
    this.swv.x += ((tx - this.sway.x) * 190 - this.swv.x * 21) * h; this.swv.y += ((ty - this.sway.y) * 190 - this.swv.y * 21) * h; this.sway.x += this.swv.x * h; this.sway.y += this.swv.y * h; this.breath += dt;
    const mv = Math.min(1, s.move), b = s.bob; pos.x += this.sway.x + Math.cos(b * .5) * .009 * mv + Math.sin(this.breath * .9) * .0012; pos.y += this.sway.y - Math.abs(Math.sin(b * .5)) * .011 * mv + Math.sin(this.breath * 1.5) * .0022;
    let roll = .13 - this.sway.x * 2.2 + Math.cos(b * .5) * .02 * mv, pit = -.05 + this.sway.y * 2 - this.low * .5, ya = Math.PI + clamp(Math.atan2(pos.x, Math.max(.7, s.D)) * .85, 0, .42) + .06;
    if (this.shake > 0) { this.shake -= dt; const f = Math.min(1, this.shake * 6), w = Math.sin(this.breath * 41) * f; pos.y += w * .042 + .02 * f; pos.x -= .02 * f; roll += .22 * f + w * .1; pit += w * .12; }
    if (this.dip) { const d = this.dip; d.t += dt; if (d.t > .15 && !d.done) { d.done = true; d.fn(); } const u = d.t < .15 ? sm(d.t, 0, .15) : 1 - sm(d.t, .15, .4); pos.y -= u * .3; roll -= u * .5; pit -= u * .5; if (d.t > .4) this.dip = null; }
    // si el muro está muy cerca, se recoge hacia el ojo: se ve igual, pero no lo atraviesa
    const L = pos.length(), dir = (this.dr ||= V()).copy(pos).divideScalar(L).applyQuaternion(cam.quaternion), free = Math.min(s.D * .97, s.clear ? s.clear(cam.position, dir, .8) : 9), kz = clamp((free - .03) / (L + .075), .16, 1); this.kz = kz < (this.kz ?? 1) ? kz : lerp(this.kz ?? 1, kz, damp(8, dt)); pos.multiplyScalar(this.kz);
    e.set(pit, ya, roll); q.setFromEuler(e).premultiply(cam.quaternion); pos.applyQuaternion(cam.quaternion).add(cam.position);
    // postura en el muro
    if (s.w) {
      const M = this.M ||= new THREE.Matrix4(), t = this.t ||= V(), z = this.z ||= V(), o = this.o ||= V(), d = Math.max(.018, s.d), far = o.copy(s.w).sub(cam.position).length(), side = Math.min(.06, d * .34); o.set(.62, -.78, 0).applyQuaternion(cam.quaternion); o.addScaledVector(s.n, -o.dot(s.n)).multiplyScalar(side); t.copy(s.w).addScaledVector(s.n, d).add(o);   // la boquilla queda algo abajo y a la derecha: deja ver el trazo
      const R = s.reach ?? REACH, l = t.distanceTo(cam.position); if (l > R) t.sub(cam.position).multiplyScalar((R + (1 - Math.exp(-(l - R) * .25)) * .35) / l).add(cam.position); z.copy(t).sub(s.w).normalize(); if (z.dot(s.n) < .2) z.copy(s.n);
      M.lookAt(z, o.set(0, 0, 0), s.up); const wq = (this.q2 ||= Q()).setFromRotationMatrix(M); wq.multiply(inv.setFromAxisAngle(o.set(0, 1, 0), Math.PI)); const vx = s.vel[0], vy = s.vel[1]; this.tr = (this.tr || 0) + ((s.act ? clamp(-vx * .09, -.4, .4) : 0) + .14 - (this.tr || 0)) * damp(12, dt); this.tp = (this.tp || 0) + ((s.act ? clamp(vy * .06, -.3, .3) : 0) - (this.tp || 0)) * damp(12, dt); wq.multiply(inv.setFromEuler(e.set(this.tp, 0, this.tr)));
      const nz = z.copy(NOZZLE).applyQuaternion(wq); t.sub(nz); if (!this.has || this.p < .02) { this.wp.copy(t); this.wq.copy(wq); this.has = true; } else { this.wp.lerp(t, s.act ? damp(70, dt) : damp(20, dt)); this.wq.slerp(wq, damp(22, dt)); }
    } else if (this.p <= 0) this.has = false;
    if (g > 0 && this.has) { pos.lerp(this.wp, g); pos.addScaledVector(this.dr.copy(UPV).applyQuaternion(cam.quaternion), Math.sin(g * Math.PI) * .018); q.slerp(this.wq, g); }
    const sc = lerp(this.kz, 1, g), c = this.can; c.position.copy(pos); c.quaternion.copy(q); c.scale.setScalar(sc); c.updateMatrixWorld(); this.press += ((s.act ? 1 : 0) - this.press) * damp(s.act ? 40 : 18, dt); this.U.uP.value.set(0, -(.0012 + .0026 * this.press) * (this.unit || 1), 0); c.userData.press?.(this.press); this.nozzle.copy(NOZZLE).applyMatrix4(c.matrixWorld);
    // brazo
    const S = this.S, A = S.A.value.copy(WRIST).addScaledVector(ARM, .034).applyMatrix4(c.matrixWorld), D = this.dr.copy(ARM).applyQuaternion(c.quaternion), far = clamp((A.distanceTo(cam.position) - 2.7) / .5, 0, 1), sh = (this.sh ||= V()).set(.30 * Math.max(.6, nx), -.47, -.02).multiplyScalar(lerp(this.kz, 1, g)).applyQuaternion(cam.quaternion).add(cam.position), end = (this.en ||= V()).copy(A).addScaledVector(D, .34); sh.lerp(end, far); const len = A.distanceTo(sh); S.B.value.copy(A).addScaledVector(D, Math.min(.22, len * .42) * sc); S.C.value.copy(sh); S.R.value.set(1, 0, 0).applyQuaternion(c.quaternion); S.Z.value.set(sc, len / sc * 1.04, far);
  }
}
const UPV = V(0, 1, 0);
