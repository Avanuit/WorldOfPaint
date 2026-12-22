// Motor de spray: cada muro tiene un lienzo en la GPU (color + acabado) y la pintura
// se deposita como miles de gotas por segundo a lo largo de una curva suavizada.
import * as THREE from 'three';
import { widthAt, distAt } from './caps.js';
import { KMASK, MAXK } from './cardsdf.js';

const MAX = 6000, TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const PREMULT = { side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
const OUT = 'layout(location=0) out vec4 oC;layout(location=1) out vec4 oM;';

export class Surface {
  // origin: esquina inferior izquierda vista de frente; u y v unitarios; n hacia fuera
  constructor({ id, name, origin, u, v, w, h, ppm = 400, depth = .3 }, maxSize) {
    Object.assign(this, { id, name, w, h, depth });
    this.o = new THREE.Vector3(...origin); this.u = new THREE.Vector3(...u).normalize(); this.v = new THREE.Vector3(...v).normalize();
    this.n = this.u.clone().cross(this.v).normalize();
    this.ppm = Math.min(ppm, maxSize / w, maxSize / h, Math.sqrt(20e6 / (w * h)));
    this.W = Math.round(w * this.ppm); this.H = Math.round(h * this.ppm);
    this.key = id;
    // mundo → (u, v, profundidad)
    const m = new THREE.Matrix4().set(
      this.u.x / w, this.u.y / w, this.u.z / w, -this.u.dot(this.o) / w,
      this.v.x / h, this.v.y / h, this.v.z / h, -this.v.dot(this.o) / h,
      this.n.x, this.n.y, this.n.z, -this.n.dot(this.o), 0, 0, 0, 1);
    this.uniforms = { uPaint: { value: null }, uPaintM: { value: null }, uPM: { value: m }, uPN: { value: this.n }, uPOn: { value: 0 }, uPD: { value: depth }, uPPx: { value: new THREE.Vector2(1 / this.W, 1 / this.H) }, uPS: { value: new THREE.Vector2(w, h) } };
    this.box = null; this.rt = null; this.dirty = false;
  }
  alloc(renderer) {
    if (this.rt) return; const an = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.rt = new THREE.WebGLRenderTarget(this.W, this.H, { count: 2, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: an });
    this.rt.textures.forEach(t => { t.anisotropy = an; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; });
    const c = renderer.getRenderTarget(); renderer.setRenderTarget(this.rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.setRenderTarget(c);
    this.uniforms.uPaint.value = this.rt.textures[0]; this.uniforms.uPaintM.value = this.rt.textures[1];
  }
  toPx(p, out) { const d = p.clone().sub(this.o); out.x = d.dot(this.u) * this.ppm; out.y = d.dot(this.v) * this.ppm; return out; }
  toWorld(x, y, z = 0) { return this.o.clone().addScaledVector(this.u, x / this.ppm).addScaledVector(this.v, y / this.ppm).addScaledVector(this.n, z); }
  grow(x0, y0, x1, y1) { const b = this.box || (this.box = [1e9, 1e9, -1e9, -1e9]); b[0] = Math.min(b[0], x0); b[1] = Math.min(b[1], y0); b[2] = Math.max(b[2], x1); b[3] = Math.max(b[3], y1); }
  dispose() { this.rt?.dispose(); this.rt = null; }
}

export class Sprayer {
  constructor(renderer, { budget = 420e6 } = {}) {
    this.r = renderer; this.budget = budget;
    this.p = { width: 1, dist: .10, flow: 1, opDist: 1, smooth: .35, flare: .6, wrist: .5, flareMode: 'open', drips: .6, angle: 45, erase: false };
    this.cap = null; this.paint = { rgb: [0, 0, 0], m: 0, r: .6, n: 0, load: 1, press: 1 };
    this.surf = null; this.on = false; this.pull = 0; this.pulling = false; this.press = 1; this.flick = null; this.drips = []; this.hist = []; this.redoList = []; this.rec = null;
    this.gid = 0; this.heat = 0; this.now = 0; this.live = { r: .01, d: .1, op: 1, v: 0 };
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new Float32Array(MAX * 4); this.B = new Float32Array(MAX * 4); this.D = new Float32Array(MAX * 2); this.count = 0; this.hold = 0; this.inn = 0; this.shape = [0, 0];
    this.aA = new THREE.InstancedBufferAttribute(this.A, 4).setUsage(THREE.DynamicDrawUsage); this.aB = new THREE.InstancedBufferAttribute(this.B, 4).setUsage(THREE.DynamicDrawUsage);
    this.aD = new THREE.InstancedBufferAttribute(this.D, 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('d', this.aD); g.setAttribute('a', this.aA); g.setAttribute('b', this.aB); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.U = { uS: { value: new THREE.Vector2(1, 1) }, uC: { value: new THREE.Vector3() }, uF: { value: new THREE.Vector3() }, uE: { value: 0 }, uT: { value: new THREE.Matrix3() }, uD: { value: new THREE.Vector4() } }; this.K = { uKT: { value: null }, uKn: { value: 0 }, uK0: { value: 0 }, uKe: { value: .001 }, uKM: { value: Array.from({ length: MAXK }, () => new THREE.Matrix3()) }, uKS: { value: Array.from({ length: MAXK }, () => new THREE.Vector4()) }, uKP: { value: Array.from({ length: MAXK }, () => new THREE.Vector4()) } }; Object.assign(this.U, this.K); this.bb = [1e9, 1e9, -1e9, -1e9]; this.wet = new Map(); this.pool = []; this.world = null;
    // a: x, y, radio, densidad · b: ángulo, aplastado, filo, grano+semilla · d: hueco del anillo, punto central
    this.mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.U, ...PREMULT,
      vertexShader: `precision highp float;in vec3 position;in vec4 a,b;in vec2 d;uniform mat3 uT;out vec2 q;flat out vec2 e;flat out vec4 p;out vec2 px;
        void main(){e=d;float ext=pow(6.2,1./b.z)+1.5/max(a.z,.5);q=position.xy*ext;float c=cos(b.x),s=sin(b.x);vec2 l=q*vec2(1.,b.y)*a.z;px=a.xy+mat2(c,s,-s,c)*l;p=vec4(a.w,b.z,floor(b.w),fract(b.w));gl_Position=vec4((uT*vec3(px,1.)).xy,0.,1.);}`,
      fragmentShader: `precision highp float;in vec2 q;flat in vec4 p;flat in vec2 e;in vec2 px;uniform vec4 uD;uniform vec3 uC,uF;uniform float uE;${OUT}${KMASK}
        float h(vec2 v,float s){vec3 k=fract(vec3(v.xyx)*vec3(.1031,.1030,.0973)+s*.0137);k+=dot(k,k.yzx+33.33);return fract((k.x+k.y)*k.z);}
        void main(){float l=length(q),f=exp(-.69*pow(l,p.y));if(f<.012)discard;float kp=uKn>uK0?kPass(px):1.;if(kp<.004)discard;
          // abanico real de una cap: anillo cargado, hueco y punto en el centro
          f*=mix(1.,1.12*exp(-pow((l-.76)/.27,2.))+e.y*exp(-pow(l/.25,2.))+.17,e.x);float t=p.x*f;vec2 i=floor(px);float n=h(i,p.z),n2=h(floor(px*.5),p.z+7.);
          // grano: cada píxel recibe gotas enteras con cierta probabilidad en vez de un velo uniforme
          float g=p.w*1.05;float drop=.22+.5*n2;float pr=clamp(t/drop,0.,1.);float a=mix(1.-exp(-t),step(n,pr)*max(drop,1.-exp(-t)),g*(1.-.55*f));
          a=clamp(a*kp+(h(i,p.z+3.)-.5)/255.,0.,1.);if(a<=0.)discard;
          oC=vec4(uC*a*(1.-uE),a);vec3 m=vec3(uF.x,clamp(uF.y+(n-.5)*.06,.04,1.),uF.z);if(uD.w>.5)m=vec3(.5+.5*uF.x-.5*uF.z,m.y,clamp(dot(uD.xyz,vec3(px,1.)),0.,1.));   // en el atlas: metal/neón juntos y profundidad
          oM=vec4(m*a*(1.-uE),a);}` });
    this.matErase = this.mat.clone(); this.matErase.uniforms = this.U; this.matErase.blendSrc = THREE.ZeroFactor; this.matErase.blendSrcAlpha = THREE.ZeroFactor;
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.cam = new THREE.Camera();
    // copia exacta de regiones entre lienzos (historial y deshacer)
    this.cU = { t0: { value: null }, t1: { value: null }, o: { value: new THREE.Vector2() } };
    const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.copyMesh = new THREE.Mesh(tri, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.cU, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      vertexShader: 'in vec3 position;void main(){gl_Position=vec4(position,1.);}', fragmentShader: `precision highp float;uniform sampler2D t0,t1;uniform vec2 o;${OUT}void main(){ivec2 p=ivec2(gl_FragCoord.xy+o);oC=texelFetch(t0,p,0);oM=texelFetch(t1,p,0);}` }));
    this.copyMesh.frustumCulled = false; this.copyScene = new THREE.Scene(); this.copyScene.add(this.copyMesh);
    // plantillas
    this.sU = { uT: this.U.uT, uD: this.U.uD, uTex: { value: null }, uR: { value: new THREE.Vector4() }, uA: { value: 0 }, uO: { value: 1 }, uF: { value: new THREE.Vector3(0, .6, 0) }, ...this.K };
    this.stMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.sU, ...PREMULT,
      vertexShader: 'in vec3 position;in vec2 uv;uniform mat3 uT;uniform vec4 uR;uniform float uA;out vec2 v,px;void main(){v=uv;float c=cos(uA),s=sin(uA);vec2 l=position.xy*uR.zw;px=uR.xy+mat2(c,s,-s,c)*l;gl_Position=vec4((uT*vec3(px,1.)).xy,0.,1.);}',
      fragmentShader: `precision highp float;in vec2 v,px;uniform vec4 uD;uniform sampler2D uTex;uniform float uO;uniform vec3 uF;${OUT}${KMASK}void main(){vec4 t=texture(uTex,v);t.a*=uO*(uKn>uK0?kPass(px):1.);if(t.a<.01)discard;oC=vec4(t.rgb*t.a,t.a);vec3 m=uF;if(uD.w>.5)m=vec3(.5,uF.y,clamp(dot(uD.xyz,vec3(px,1.)),0.,1.));oM=vec4(m*t.a,t.a);}` }));
    this.stMesh.frustumCulled = false; this.stScene = new THREE.Scene(); this.stScene.add(this.stMesh);
  }

  // ── Leyes de la lata ────────────────────────────────────────────────────
  // Cerca: línea estrecha y cargada. Lejos: ancha, con niebla y cada vez más transparente.
  // base: distancia a la que sujetas la lata. Lo que se abre por gesto (flare) pierde menos carga que alejarte del muro.
  law(d, base = d) {
    const c = this.cap, k = d / .10, w = widthAt(c, d) * Math.max(1, d / .4) ** .7 * this.p.width * this.paint.press ** .5, kf = Math.sqrt(Math.max(.01, base) * d) / .10;
    const fade = Math.pow(Math.min(1.25, 1 / kf), 1.55 * this.p.opDist * (kf > 1 ? 1 : .35));
    return { w, tau: c.tau * 1.25 * fade * this.p.flow * this.paint.press ** .5 * this.paint.load * this.press, hard: clamp(c.hard * Math.pow(k, -.38), 1.9, 9), grain: clamp(c.grain * Math.pow(k, .5) * (c.spat > 1 ? 1 : .06 + .94 * Math.max(smooth(.2, .6, kf * .1), this.heat * .8)), 0, .95), hollow: (c.ring || 0) * smooth(.3, 1.05, k), core: (c.core || 0) * (.75 + .6 * smooth(1, 3.2, k)) };
  }

  get scale() { return this.p.width * this.paint.press ** .5; }
  distFor(w) { return distAt(this.cap, w / this.scale); }
  // diámetro del flare: el de cada cap, sea cual sea la distancia de la lata
  flareTo(w0, F = this.p.flare) { return Math.max(w0 * 1.2, this.cap.fl * this.scale * (.4 + .6 * F)); }

  begin(surf, x, y) {
    this.commit(); this.surf = surf; surf.alloc?.(this.r);
    this.on = true; this.flick = null; this.t0 = this.now; this.pull = 0; this.hold = 0; this.inn = !this.p.erase && (this.p.flareMode === 'in' || this.p.flareMode === 'both') && this.p.flare > .02 ? clamp(this.distFor(this.flareTo(widthAt(this.cap, this.p.dist) * this.scale)) / this.p.dist - 1, .2, 24) : 0; this.heat = 0; this.sid = Math.random() * 800 | 0; this.redoList.forEach(e => this.free(e)); this.redoList = [];
    this.rec = new Map();
    this.f = { x, y }; this.tg = { x, y }; this.prev = { x, y }; this.mid = { x, y }; this.vx = this.vy = 0; this.w = 0; this.dir = null; this.dE = this.p.dist * (.92 + this.inn); this.left = 0; this.mist = 0;
    if (this.cap.spat > 1 && !this.p.erase) this.spit(x, y);
  }
  // el trazo pasa a otro plano (una columna, un escalón, el borde de un muro) sin cortarse
  rebase(to) {
    const a = this.surf; if (a === to) return; this.use(this.paint); this.flush(); to.alloc?.(this.r); const c = q => to.toPx(a.toWorld(q.x, q.y), {});
    this.f = c(this.f); this.tg = c(this.tg); this.prev = c(this.prev); this.mid = c(this.mid); const V = a.u.clone().multiplyScalar(this.vx).addScaledVector(a.v, this.vy); this.vx = V.dot(to.u); this.vy = V.dot(to.v); this.dir = null; this.surf = to;
  }
  // puntos en píxeles del lienzo recibidos en este fotograma
  move(points, dt) {
    if (!this.on) return; const N = Math.max(points.length, Math.ceil(dt * 240)), last = this.tg;
    for (let i = 1; i <= N; i++) {
      let tx, ty; if (points.length) { const s = i / N * points.length, j = Math.min(points.length - 1, Math.floor(s - 1e-6)), a = j ? points[j - 1] : last, b = points[j], f = s - j; tx = lerp(a.x, b.x, f); ty = lerp(a.y, b.y, f); } else { tx = last.x; ty = last.y; }
      this.step(tx, ty, dt / N);
    }
    if (points.length) this.tg = { ...points[points.length - 1] };
  }
  step(tx, ty, h) {
    const s = this.surf, rate = 14 + 260 * Math.pow(1 - this.p.smooth, 2.4), k = 1 - Math.exp(-h * rate), f = this.f;
    const nx = f.x + (tx - f.x) * k, ny = f.y + (ty - f.y) * k; this.integrate(nx, ny, h, 1);
  }
  integrate(nx, ny, h, valve) {
    const s = this.surf, f = this.f, ks = 1 - Math.exp(-h / .035); let vx = (nx - f.x) / h / s.ppm, vy = (ny - f.y) / h / s.ppm;
    this.vx += (vx - this.vx) * ks; this.vy += (vy - this.vy) * ks; const v = Math.hypot(this.vx, this.vy);
    if (v > .08) { const a = Math.atan2(this.vy, this.vx); if (this.dir != null) { let da = a - this.dir; da -= TAU * Math.round(da / TAU); this.w += (clamp(da / h, -14, 14) - this.w) * (1 - Math.exp(-h / .06)); } this.dir = a; }
    // una línea a ritmo normal sale limpia; niebla y gotas aparecen al insistir en el mismo sitio
    this.heat = clamp(this.heat + (v < .12 ? h * .9 : -h * 5), 0, 1);
    // muñeca: al acelerar, la lata se separa sola del muro
    if (this.pulling) this.pull = Math.min(.45, this.pull + h * (.08 + Math.min(v, 5) * .17)); else this.pull *= Math.exp(-h * 5);
    this.inn *= Math.exp(-h * (.5 + v / Math.max(.02, this.live.r * 3.4)));   // la entrada se cierra según lo recorrido, en proporción al grosor
    const wrist = 1 + this.p.wrist * this.cap.flare * 1.25 * Math.pow(clamp(v / 4.2, 0, 1), 1.35), d = clamp(this.p.dist * (wrist + this.inn) + this.pull + this.hold, .012, 1.3);
    this.dE += (d - this.dE) * (1 - Math.exp(-h / .055));
    const open = Math.min(1, (this.now - this.t0 + .012) / .045);
    f.x = nx; f.y = ny; const m = { x: (this.prev.x + nx) / 2, y: (this.prev.y + ny) / 2 };
    this.curve(this.mid, this.prev, m, h, this.dE, valve * open, 1); this.prev = { x: nx, y: ny }; this.mid = m; this.now += h; this.live.v = v;
  }
  curve(a, c, b, h, d, valve, widthMul) {
    const L = Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(b.x - c.x, b.y - c.y), s = this.surf, l = this.law(d, Math.min(d, this.p.dist)), sh = this.shape = [l.hollow, l.core], r = Math.max(.6, l.w * widthMul * s.ppm / 2), cap = this.cap;
    const flat = cap.flat || 1, step = Math.max(.7, r * flat * .16); this.live.r = r / s.ppm; this.live.d = d; this.live.op = 1 - Math.exp(-l.tau * .9);
    // carga total del tramo: por recorrido (línea constante) + por tiempo (si te paras, se acumula)
    const v = L / h / s.ppm, slow = 1 / (1 + Math.pow(v / 4.5, 1.2) * .55), total = valve * l.tau * (1 + .55 * l.hollow) * (L / r * .82 * slow / Math.pow(flat, .55) + h * 5.5);
    this.left += L; const n = Math.max(1, Math.min(120, Math.ceil(L / step))), dens = total / n, ang = (this.p.angle) * Math.PI / 180;
    for (let i = 0; i < n; i++) { const t = (i + Math.random()) / n, u = 1 - t, x = u * u * a.x + 2 * u * t * c.x + t * t * b.x, y = u * u * a.y + 2 * u * t * c.y + t * t * b.y; this.dab(x, y, r, dens, cap.flat ? ang : 0, flat, l.hard, l.grain); }
    if (this.p.erase) return;
    this.shape = [0, 0]; const dirty = cap.spat > 1 ? 1 : Math.max(this.heat ** 1.5, .5 * smooth(.3, .7, Math.sqrt(d * Math.min(d, this.p.dist)))); // niebla alrededor de la línea
    this.mist += L / r + h * 6; while (this.mist > 1.1) { this.mist -= 1.1; const t = Math.random(); this.dab(lerp(a.x, b.x, t), lerp(a.y, b.y, t), r * 1.5, .015 * l.tau * valve * (1 + d * 4) * dirty, 0, 1, 1.9, .95); }
    // gotas sueltas: más si la lata está muy cerca
    const sp = cap.spat * (L / r * .10 + h * 7) * valve * clamp(.07 / d, .35, 2.4) * dirty; let k = sp + Math.random() * .999 | 0;
    while (k-- > 0) { const th = Math.random() * TAU, q = r * (1.05 + Math.abs(gauss()) * .6), t = Math.random(); this.dab(lerp(a.x, b.x, t) + Math.cos(th) * q, lerp(a.y, b.y, t) + Math.sin(th) * q, (.7 + Math.random() ** 3 * 2.6) * s.ppm / 400, 1.6, 0, 1, 6, 0); }
    this.soak(b.x, b.y, r, total * clamp(r / 6, .5, 1) / Math.max(1, L / r), h);
  }
  // humedad en rejilla de 2,5 cm: si un punto recibe demasiada pintura, chorrea hacia donde cae el plano
  soak(x, y, r, amt, h) {
    const s = this.surf, gm = Math.hypot(s.u.y, s.v.y); if (this.p.drips <= 0 || gm < .35 || s.n.y < -.5) return; const w = s.toWorld(x, y), k = Math.round(w.x / .025) + ',' + Math.round(w.y / .025) + ',' + Math.round(w.z / .025), c = this.wet.get(k) || { a: 0, t: this.now }; if (this.wet.size > 6000) this.wet.clear(); this.wet.set(k, c);
    c.a = c.a * Math.exp(-(this.now - c.t) * .45) + Math.min(amt, 2.2); c.t = this.now; const th = 15 / (this.p.drips * 1.4 * this.cap.drip);
    if (c.a > th && Math.random() < h * 26) { c.a *= .5; const gx = -s.u.y / gm, gy = -s.v.y / gm; this.drips.push({ s, gx, gy, x: x + gauss() * r * .45 * Math.abs(gy) + gx * r * .3, y: y + gauss() * r * .45 * Math.abs(gx) + gy * r * .3, v: (.05 + Math.random() * .09) * gm, w: (.0014 + Math.random() * .0016) * s.ppm * (1 + this.p.width * .15), life: .35 + Math.random() * 1.6 * this.p.drips, t: 0, wob: Math.random() * 9, c: this.colorKey() }); if (this.drips.length > 60) this.drips.shift(); }
  }
  spit(x, y) { this.shape = [0, 0]; const n = this.cap.spat * 3 | 0; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = this.live.r * this.surf.ppm * (1 + Math.random() * 2); this.dab(x + Math.cos(a) * q, y + Math.sin(a) * q, (.8 + Math.random() * 1.6) * this.surf.ppm / 400, 1.4, 0, 1, 6, 0); } }

  end() {
    if (!this.on) return; this.on = false; const v = Math.hypot(this.vx, this.vy);
    // flare de salida, como en un muro de verdad: la línea se abre recta y poco a poco, en proporción a su grosor,
    // y la mano frena hasta dejar la cabeza redonda con su anillo y su punto.
    if (!this.p.erase && this.p.flare > .02 && v > .35 && this.p.flareMode !== 'off' && this.p.flareMode !== 'in') {
      const F = this.p.flare, w0 = this.live.r * 2, needle = this.p.flareMode === 'needle'; let V = Math.min(v, 3.2), T = .1 + .24 * F, w1 = w0;
      // el gesto rápido abre del todo; el recorrido es proporcional al diámetro, así cada cap deja su propia gota
      if (!needle) { w1 = w0 + (this.flareTo(w0) - w0) * (.45 + .55 * smooth(.35, 1.5, v)); const L = Math.max(.02, (w1 - w0) / .5); T = clamp(L / (V * .677), .1, .5); V = Math.min(V * 1.4, L / (.677 * T)); w1 = Math.min(w1, w0 + V * T * .677 * .62); }
      this.flick = { t: 0, T, v: V, dir: Math.atan2(this.vy, this.vx), w: this.w, d0: this.dE, w0, w1 }; }
    else this.tail();
  }
  tail() { if (this.f) this.curve(this.mid, this.prev, { ...this.f }, 1 / 240, this.dE, .6, 1); this.closing = true; }
  runFlick(dt) {
    const k = this.flick, n = Math.max(1, Math.ceil(dt * 300)), h = dt / n, s = this.surf;
    for (let i = 0; i < n && this.flick; i++) {
      k.t += h; const q = k.t / k.T; if (q >= 1) { this.flick = null; this.closing = true; break; }
      const needle = this.p.flareMode === 'needle', go = needle ? 1 - q * .4 : 1 - q * q * .97; k.dir += k.w * h * (1 - q) * (needle ? .8 : .55); const sp = k.v * go, nx = this.f.x + Math.cos(k.dir) * sp * h * s.ppm, ny = this.f.y + Math.sin(k.dir) * sp * h * s.ppm;
      k.L = (k.L || 0) + sp * h; const m = { x: (this.prev.x + nx) / 2, y: (this.prev.y + ny) / 2 }, w = k.w0 + (k.w1 - k.w0) * Math.min(1, k.L / (k.v * k.T * .67)) ** 1.2, openD = Math.max(k.d0, this.distFor(w)), wide = w / this.law(openD).w;
      this.curve(this.mid, this.prev, m, h, needle ? k.d0 : openD, needle ? 1 - q ** 4 : 1 - .74 * smooth(.5, .95, q), needle ? Math.max(.06, 1 - q) : wide); this.prev = { x: nx, y: ny }; this.mid = m; this.f = { x: nx, y: ny }; this.now += h;
    }
  }

  dab(x, y, r, dens, ang, flat, hard, grain) {
    if (this.count >= MAX) this.flush(); const i = this.count++ * 4, A = this.A, B = this.B, e = r * Math.pow(6.2, 1 / hard) + 3;
    A[i] = x; A[i + 1] = y; A[i + 2] = r; A[i + 3] = dens; B[i] = ang; B[i + 1] = flat; B[i + 2] = hard; B[i + 3] = ((this.sid | 0) + (this.now * 12 | 0) * 7 + (Math.random() * 6 | 0)) % 900 + Math.min(.95, grain); this.D[i / 2] = this.shape[0]; this.D[i / 2 + 1] = this.shape[1];
    const b = this.bb; { if (x - e < b[0]) b[0] = x - e; if (y - e < b[1]) b[1] = y - e; if (x + e > b[2]) b[2] = x + e; if (y + e > b[3]) b[3] = y + e; }
  }
  colorKey() { const p = this.paint; return { rgb: [...p.rgb], m: p.m, r: p.r, n: p.n }; }
  use(c) { this.U.uC.value.set(...c.rgb); this.U.uF.value.set(c.m, c.r, c.n); }
  flush() {
    if (!this.count) return; const n = this.count * 4;
    for (const at of [this.aA, this.aB, this.aD]) { at.clearUpdateRanges(); at.addUpdateRange(0, at === this.aD ? n / 2 : n); at.needsUpdate = true; }
    this.mesh.geometry.instanceCount = this.count; this.mesh.material = this.p.erase && !this.dripping ? this.matErase : this.mat; this.U.uE.value = this.p.erase && !this.dripping ? 1 : 0;
    this.count = 0; this.splat(this.scene, this.p.erase && !this.dripping);
  }
  // dibuja el lote en cada lienzo que toca: el muro propio, los muros coplanares y las baldosas del resto
  splat(scene, erasing) {
    const s = this.surf, b = this.bb, W = this.world, T = this.U.uT.value; this.bb = [1e9, 1e9, -1e9, -1e9]; if (!(b[2] > b[0])) return; const kk = this.masks(s);
    this.U.uD.value.w = 0; for (const q of W ? kk.length ? [...W.surfaces, ...kk] : W.surfaces : [s]) {
      let x0 = b[0], y0 = b[1], x1 = b[2], y1 = b[3]; if (q !== s) { if (q.n.dot(s.n) < .9) continue; const P = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => s.toWorld(...p)); if (Math.abs(P[0].clone().sub(q.o).dot(q.n)) > Math.max(q.depth, .3)) continue; const c = P.map(p => q.toPx(p, {})); x0 = Math.min(...c.map(p => p.x)); x1 = Math.max(...c.map(p => p.x)); y0 = Math.min(...c.map(p => p.y)); y1 = Math.max(...c.map(p => p.y)); }
      if (x1 <= 0 || y1 <= 0 || x0 >= q.W || y0 >= q.H || (erasing && !q.rt)) continue; q.alloc(this.r);
      this.K.uK0.value = q.S ? kk.indexOf(q) + 1 : 0; if (q === s) T.set(2 / q.W, 0, -1, 0, 2 / q.H, -1, 0, 0, 1); else { const o = q.toPx(s.o, {}), k = q.ppm / s.ppm, uu = s.u.dot(q.u) * k, vu = s.v.dot(q.u) * k, uv = s.u.dot(q.v) * k, vv = s.v.dot(q.v) * k; T.set(uu * 2 / q.W, vu * 2 / q.W, o.x * 2 / q.W - 1, uv * 2 / q.H, vv * 2 / q.H, o.y * 2 / q.H - 1, 0, 0, 1); }
      this.touch(q, x0, y0, x1, y1); this.draw(scene, q.rt); q.uniforms.uPOn.value = 1; q.dirty = true;
    }
    this.K.uK0.value = 0; const A = W?.atlas; if (!A || (!s.free && b[0] >= 0 && b[1] >= 0 && b[2] <= s.W && b[3] <= s.H)) return;
    const list = A.cover(s, b, erasing ? null : this.copy, W.light ? t => W.light(t, s) : null); if (A.full) { A.full = false; this.onfull?.(); } if (!list.length) return; for (const t of list) this.touch(A, t.x, t.y, t.x + A.tile, t.y + A.tile);
    const rt = A.rt; rt.scissorTest = true; list.forEach((t, i) => { this.mips(rt, i === list.length - 1); A.matrix(s, t, T); A.depth(s, t, this.U.uD.value); const e = T.elements; e[0] *= 2 / A.W; e[3] *= 2 / A.W; e[6] = e[6] * 2 / A.W - 1; e[1] *= 2 / A.H; e[4] *= 2 / A.H; e[7] = e[7] * 2 / A.H - 1; rt.scissor.set(t.x, t.y, A.tile, A.tile); this.draw(scene, rt); A.dirty.add(t.k); }); rt.scissorTest = false; rt.scissor.set(0, 0, A.W, A.H);
  }
  // cartones pegados sobre este plano: cada uno recibe la pintura que le cae y tapa lo que tiene debajo
  setCards(list, tex) { this.cards = list; this.K.uKT.value = null; Object.defineProperty(this.K.uKT, 'value', { get: () => tex.value, set() {} }); }
  masks(s) { const K = this.K, l = (this.cards || []).filter(k => k.n.dot(s.n) > .85 && Math.abs(s.o.clone().sub(k.c).dot(k.n)) < .3); K.uKn.value = l.length; K.uKe.value = .0009 + .006 * Math.min(.4, this.live.d); l.forEach((k, i) => { const q = 1 / s.ppm, d = s.o.clone().sub(k.c); K.uKM.value[i].set(s.u.dot(k.u) * q, s.v.dot(k.u) * q, d.dot(k.u), s.u.dot(k.v) * q, s.v.dot(k.v) * q, d.dot(k.v), 0, 0, 1); K.uKS.value[i].copy(k.S); K.uKP.value[i].copy(k.P); }); return l; }
  forget(t) { for (const L of [this.hist, this.redoList]) for (let i = L.length - 1; i >= 0; i--) { const e = L[i], gone = e.parts.filter(p => p.t === t); if (!gone.length) continue; gone.forEach(p => this.recycle(p.img)); e.parts = e.parts.filter(p => p.t !== t); e.bytes = e.parts.reduce((a, p) => a + p.w * p.h * 8, 0); if (!e.parts.length) L.splice(i, 1); } if (this.rec) for (const [k, p] of this.rec) if (p.t === t) { this.recycle(p.img); this.rec.delete(k); } }
  mips(rt, v) { rt.textures.forEach(t => { t.generateMipmaps = v; }); }
  // antes de pintar por primera vez en un trozo, se guarda cómo estaba
  touch(t, x0, y0, x1, y1) {
    const rec = this.rec; if (!rec || !this.budget) return; const G = 512; for (let j = Math.max(0, Math.floor(y0 / G)); j * G < Math.min(y1, t.H); j++) for (let i = Math.max(0, Math.floor(x0 / G)); i * G < Math.min(x1, t.W); i++) { const k = t.key + ':' + i + ',' + j; if (rec.has(k)) continue; const x = i * G, y = j * G, w = Math.min(G, t.W - x), h = Math.min(G, t.H - y), img = this.newRT(w, h); this.blit(t.rt, img, x, y, 0, 0, w, h); rec.set(k, { t, x, y, w, h, img }); }
  }
  draw(scene, rt) { const r = this.r, c = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; r.setRenderTarget(rt); r.render(scene, this.cam); r.setRenderTarget(c); r.autoClear = ac; }
  update(dt) {
    if (!this.surf) return; if (this.flick) this.runFlick(dt); this.use(this.paint); this.flush();
    if (!this.on) this.now += dt;
    if (this.drips.length) {
      const keep = this.surf; this.dripping = true; this.shape = [0, 0]; let key = null;
      this.drips = this.drips.filter(d => { const s = d.s; if (key && (key !== d.c || this.surf !== s)) this.flush(); key = d.c; this.surf = s; this.use(d.c); d.t += dt; const q = d.t / d.life; if (q >= 1 || (!s.free && d.y < 2)) { this.dab(d.x, d.y, d.w * 1.15, 3, 0, 1, 6, 0); return false; }
        const L = d.v * (1 - q * q) * dt * s.ppm * (.6 + .6 * Math.abs(Math.sin(d.t * 3 + d.wob))), n = Math.max(1, Math.ceil(L / (d.w * .5))); for (let i = 0; i < n; i++) { const wb = Math.sin((d.x * d.gx + d.y * d.gy) * .045 + d.wob) * .05; d.x += d.gx * L / n - d.gy * wb; d.y += d.gy * L / n + d.gx * wb; this.dab(d.x, d.y, d.w * (1 - q * .35), 1.1, 0, 1, 5, 0); } return true; });
      this.flush(); this.surf = keep; this.dripping = false;
    } else if (this.closing) this.commit();
  }

  // ── Historial ───────────────────────────────────────────────────────────
  copy = (...a) => this.blit(...a);
  newRT(w, h) { const i = this.pool.findIndex(p => p.width === w && p.height === h); return i >= 0 ? this.pool.splice(i, 1)[0] : new THREE.WebGLRenderTarget(w, h, { count: 2, depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
  recycle(rt) { if (rt.width === 512 && rt.height === 512 && this.pool.length < 40) this.pool.push(rt); else rt.dispose(); }
  blit(src, dst, sx, sy, dx, dy, w, h) {
    const r = this.r, c = r.getRenderTarget(), ac = r.autoClear; this.cU.t0.value = src.textures[0]; this.cU.t1.value = src.textures[1]; this.cU.o.value.set(sx - dx, sy - dy);
    dst.viewport.set(dx, dy, w, h); dst.scissor.set(dx, dy, w, h); dst.scissorTest = true; r.autoClear = false; r.setRenderTarget(dst); r.render(this.copyScene, this.cam);
    dst.viewport.set(0, 0, dst.width, dst.height); dst.scissor.set(0, 0, dst.width, dst.height); dst.scissorTest = false; r.setRenderTarget(c); r.autoClear = ac;
  }
  commit() {
    if (this.on) { this.on = false; } if (this.flick) this.flick = null; const rec = this.rec; this.closing = false; if (!rec || !this.surf) return; this.use(this.paint); this.flush(); this.rec = null; if (!rec.size) return;
    const parts = [...rec.values()]; for (const p of parts) p.t.grow && p.t.key !== '@' && p.t.grow(p.x, p.y, p.x + p.w, p.y + p.h);
    this.hist.push({ gid: this.gid, parts, bytes: parts.reduce((a, p) => a + p.w * p.h * 8, 0) }); let tot = this.hist.reduce((a, e) => a + e.bytes, 0); while (tot > this.budget && this.hist.length > 1) { const e = this.hist.shift(); tot -= e.bytes; this.free(e); }
    // si aún chorrea, lo que caiga cuenta como un paso aparte
    if (this.drips.length) { this.rec = new Map(); this.closing = true; }
    this.onchange?.();
  }
  free(e) { e.parts.forEach(p => this.recycle(p.img)); }
  // deshacer y rehacer son lo mismo: se intercambia lo guardado con lo que hay en el muro
  swap(e) {
    e.parts.forEach((p, i) => { const now = this.newRT(p.w, p.h), last = !e.parts.slice(i + 1).some(q => q.t === p.t); this.blit(p.t.rt, now, p.x, p.y, 0, 0, p.w, p.h); this.mips(p.t.rt, last); this.blit(p.img, p.t.rt, 0, 0, p.x, p.y, p.w, p.h); this.recycle(p.img); p.img = now; if (p.t.key === '@') { for (const t of p.t.tiles.values()) if (t.x >= p.x && t.x < p.x + p.w && t.y >= p.y && t.y < p.y + p.h) p.t.dirty.add(t.k); } else p.t.dirty = true; }); this.onchange?.();
  }
  undo() { this.drips = []; this.commit(); const g = this.hist.at(-1)?.gid; if (g == null) return false; while (this.hist.length && this.hist.at(-1).gid === g) { const e = this.hist.pop(); this.redoList.push(e); this.swap(e); } return true; }   // todo el gesto de una vez
  redo() { const g = this.redoList.at(-1)?.gid; if (g == null) return false; while (this.redoList.length && this.redoList.at(-1).gid === g) { const e = this.redoList.pop(); this.hist.push(e); this.swap(e); } return true; }
  wipe(t, rects) { this.drips = []; this.commit(); this.gid++; this.surf ||= t; this.rec = new Map(); const r = this.r, c = r.getRenderTarget(), rt = t.rt; for (const [x, y, w, h] of rects) { this.touch(t, x, y, x + w, y + h); rt.scissor.set(x, y, w, h); rt.scissorTest = true; r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); } rt.scissorTest = false; rt.scissor.set(0, 0, rt.width, rt.height); r.setRenderTarget(c); this.mips(rt, true); this.blit(this.none1 ||= this.newRT(1, 1), rt, 0, 0, rt.width - 1, rt.height - 1, 1, 1); this.commit(); }
  clearSurface(s) { if (!s?.rt) return; this.wipe(s, [[0, 0, s.W, s.H]]); s.dirty = true; s.box = null; }
  clearNear(A, p, R) { const l = [...A.tiles.values()].filter(t => A.center(t).distanceTo(p) < R); if (!l.length) return false; this.wipe(A, l.map(t => [t.x, t.y, A.tile, A.tile])); l.forEach(t => A.dirty.add(t.k)); return true; }
  stamp(surf, tex, x, y, w, h, ang, op = 1) { this.sU.uO.value = op; this.commit(); this.gid++; this.surf = surf; surf.alloc?.(this.r); const R = Math.hypot(w, h) / 2; this.rec = new Map(); this.bb = [x - R, y - R, x + R, y + R]; this.sU.uTex.value = tex; this.sU.uR.value.set(x, y, w / 2, h / 2); this.sU.uA.value = ang; this.splat(this.stScene, false); this.commit(); }
  blitOne(rt, one, x, y) { const q = this.copyMesh.material, m = q.clone(); m.uniforms = { t0: { value: rt.textures[0] }, o: { value: new THREE.Vector2(Math.floor(x), Math.floor(y)) } }; m.fragmentShader = 'precision highp float;uniform sampler2D t0;uniform vec2 o;out vec4 c;void main(){c=texelFetch(t0,ivec2(gl_FragCoord.xy+o),0);}'; this.copyMesh.material = m; this.draw(this.copyScene, one); this.copyMesh.material = q; m.dispose(); }
  reset() { this.drips = []; this.commit(); this.drips = []; this.rec = null; [...this.hist, ...this.redoList].forEach(e => this.free(e)); this.hist = []; this.redoList = []; this.wet.clear(); this.surf = null; }

  // ── Guardar y recuperar ─────────────────────────────────────────────────
  async readTile(A, t) { const d = await this.read({ rt: A.rt, W: A.W, H: A.H, box: [t.x, t.y, t.x + A.tile, t.y + A.tile] }); if (!d) return null; let any = false; for (let i = 3; i < d.data[0].length; i += 4) if (d.data[0][i]) { any = true; break; } return any ? { a: t.a, c: t.c, w: d.w, h: d.h, data: d.data } : null; }
  writeTile(A, d, light) { if (d.w !== A.tile) return this.scaleTile(A, d, light); const t = A.get(d.a, d.c, this.copy, light); if (!t) return; const tx = d.data.map(b => { const q = new THREE.DataTexture(b, d.w, d.h); q.needsUpdate = true; return q; }); this.blit({ textures: tx }, A.rt, 0, 0, t.x, t.y, d.w, d.h); tx.forEach(q => q.dispose()); }
  scaleTile(A, d, light) { const n = A.tile, k = d.w / n; d = { ...d, w: n, h: n, data: d.data.map(b => { const o = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const f = ((y * k | 0) * d.w + (x * k | 0)) * 4; o.set(b.subarray(f, f + 4), (y * n + x) * 4); } return o; }) }; this.writeTile(A, d, light); }
  async read(s) {
    if (!s.box || !s.rt) return null; const x = Math.max(0, s.box[0]), y = Math.max(0, s.box[1]), w = Math.min(s.W, s.box[2]) - x, h = Math.min(s.H, s.box[3]) - y; if (w < 1 || h < 1) return null; const out = [];
    const one = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }), quad = this.copyMesh.material.clone(); quad.uniforms = { t0: { value: null }, o: { value: new THREE.Vector2(x, y) } }; quad.fragmentShader = 'precision highp float;uniform sampler2D t0;uniform vec2 o;out vec4 c;void main(){c=texelFetch(t0,ivec2(gl_FragCoord.xy+o),0);}'; const keep = this.copyMesh.material;
    for (let i = 0; i < 2; i++) { quad.uniforms.t0.value = s.rt.textures[i]; this.copyMesh.material = quad; this.draw(this.copyScene, one); this.copyMesh.material = keep; const buf = new Uint8Array(w * h * 4); await this.r.readRenderTargetPixelsAsync(one, 0, 0, w, h, buf); out.push(buf); }
    one.dispose(); quad.dispose(); return { x, y, w, h, W: s.W, H: s.H, data: out };
  }
  write(s, d) {
    s.alloc(this.r); const k = s.W / d.W, same = d.W === s.W && d.H === s.H, tx = d.data.map(b => { const t = new THREE.DataTexture(b, d.w, d.h); if (!same) t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; });
    // guardado con otra resolución (p. ej. el modo ligero del móvil): se reescala
    const keep = this.copyMesh.material; if (!same) { d = { x: Math.floor(d.x * k), y: Math.floor(d.y * k), w: Math.max(1, Math.floor(d.w * k)), h: Math.max(1, Math.floor(d.h * k)) }; const m = this.copyMesh.material = keep.clone(); m.uniforms = { ...this.cU, z: { value: new THREE.Vector2(1 / d.w, 1 / d.h) } }; m.fragmentShader = `precision highp float;uniform sampler2D t0,t1;uniform vec2 o,z;${OUT}void main(){vec2 p=(gl_FragCoord.xy+o)*z;oC=texture(t0,p);oM=texture(t1,p);}`; }
    this.blit({ textures: tx }, s.rt, 0, 0, d.x, d.y, d.w, d.h); if (!same) { this.copyMesh.material.dispose(); this.copyMesh.material = keep; } tx.forEach(t => t.dispose()); s.grow(d.x, d.y, d.x + d.w, d.y + d.h); s.uniforms.uPOn.value = 1; return true;
  }
}
function smooth(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function gauss() { return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random()); }
