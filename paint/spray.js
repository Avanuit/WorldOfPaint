// Motor de spray: cada muro tiene un lienzo en la GPU (color + acabado) y la pintura
// se deposita como miles de gotas por segundo a lo largo de una curva suavizada.
import * as THREE from 'three';
import { widthAt, distAt } from './caps.js';
import { KMASK, MAXK } from './cardsdf.js';
import { Lens, Gather, bump, AIR, ZN, homography } from './project.js';
import { PLANE, AX, TS, DZ, OFF } from './atlas.js';
import { read } from './read.js';

const MAX = 6000, LAY = 2048, TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const PREMULT = { side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
const V4 = () => ({ value: Array.from({ length: MAXK }, () => new THREE.Vector4()) }), V3 = () => ({ value: new THREE.Vector3() });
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
  dispose() { this.rt?.dispose(); this.rt = null; this.hR?.dispose(); this.hR = null; }
}

export class Sprayer {
  constructor(renderer, { budget = 420e6 } = {}) {
    this.r = renderer; this.budget = budget;
    this.p = { width: 1, dist: .10, flow: 1, opDist: 1, smooth: .35, flare: .6, wrist: .5, flareMode: 'open', drips: .6, angle: 45, erase: false };
    this.cap = null; this.paint = { rgb: [0, 0, 0], m: 0, r: .6, n: 0, load: 1, press: 1 };
    this.surf = null; this.on = false; this.open = 0; this.pulling = false; this.fall = 1; this.soft = 0; this.press = 1; this.flick = null; this.drips = []; this.hist = []; this.redoList = []; this.rec = null;
    this.gid = 0; this.heat = 0; this.now = 0; this.live = { r: .01, d: .1, op: 1, v: 0 };
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new Float32Array(MAX * 4); this.B = new Float32Array(MAX * 4); this.D = new Float32Array(MAX * 2); this.count = 0; this.hold = 0; this.inn = 0; this.shape = [0, 0];
    this.aA = new THREE.InstancedBufferAttribute(this.A, 4).setUsage(THREE.DynamicDrawUsage); this.aB = new THREE.InstancedBufferAttribute(this.B, 4).setUsage(THREE.DynamicDrawUsage);
    this.aD = new THREE.InstancedBufferAttribute(this.D, 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('d', this.aD); g.setAttribute('a', this.aA); g.setAttribute('b', this.aB); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.U = { uS: { value: new THREE.Vector2(1, 1) }, uC: { value: new THREE.Vector3() }, uF: { value: new THREE.Vector3() }, uE: { value: 0 }, uT: { value: new THREE.Matrix3() }, uD: { value: new THREE.Vector4() } }; this.K = { uKT: { value: null }, uKn: { value: 0 }, uK0: { value: 0 }, uKe: { value: .001 }, uKU: V4(), uKV: V4(), uKW: V4(), uKS: { value: Array.from({ length: MAXK }, () => new THREE.Vector4()) }, uKP: { value: Array.from({ length: MAXK }, () => new THREE.Vector4()) } }; this.V = { uLe: V3(), uLu: V3(), uLv: V3(), uLw: V3(), uLr: V3(), uLb: { value: new THREE.Vector4() }, uZ: { value: null }, uSee: { value: 0 }, uTol: { value: .03 }, uWo: V3(), uWx: V3(), uWy: V3(), uWn: V3(), uWp: { value: 0 } }; Object.assign(this.U, this.K, this.V); this.bb = [1e9, 1e9, -1e9, -1e9]; this.wet = new Map(); this.pool = []; this.world = null;
    // a: x, y, radio, densidad · b: ángulo, aplastado, filo, grano+semilla · d: hueco del anillo, punto central
    this.mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.U, ...PREMULT,
      vertexShader: `precision highp float;in vec3 position;in vec4 a,b;in vec2 d;uniform mat3 uT;out vec2 q;flat out vec2 e;flat out vec4 p;out vec2 px;
        void main(){e=d;float ext=pow(6.2,1./b.z)+1.5/max(a.z,.5);q=position.xy*ext;float c=cos(b.x),s=sin(b.x);vec2 l=q*vec2(1.,b.y)*a.z;px=a.xy+mat2(c,s,-s,c)*l;p=vec4(a.w,b.z,floor(b.w),fract(b.w));vec3 h=uT*vec3(px,1.);gl_Position=vec4(h.xy,0.,h.z);}`,
      fragmentShader: `precision highp float;in vec2 q;flat in vec4 p;flat in vec2 e;in vec2 px;uniform vec4 uD;uniform vec3 uC,uF,uWo,uWx,uWy,uWn;uniform float uE,uWp;${OUT}${KMASK}${AIR}
        float h(vec2 v,float s){vec3 k=fract(vec3(v.xyx)*vec3(.1031,.1030,.0973)+s*.0137);k+=dot(k,k.yzx+33.33);return fract((k.x+k.y)*k.z);}
        float h1(float x){return fract(sin(x*127.1)*43758.5453);}float n1(float x){float i=floor(x),f=x-i;f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
        float vn(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec4 a=vec4(h(i.xy+i.z*17.,0.),h(i.xy+vec2(1,0)+i.z*17.,0.),h(i.xy+vec2(0,1)+i.z*17.,0.),h(i.xy+1.+i.z*17.,0.)),b=vec4(h(i.xy+i.z*17.+17.,0.),h(i.xy+vec2(1,0)+i.z*17.+17.,0.),h(i.xy+vec2(0,1)+i.z*17.+17.,0.),h(i.xy+1.+i.z*17.+17.,0.));vec4 c=mix(a,b,f.z);return mix(mix(c.x,c.y,f.x),mix(c.z,c.w,f.x),f.y);}
        // puntas que tocan el muro: borde nítido, vetas a lo largo del trazo y, si va seco, solo agarra parte
        float nib(vec3 P){float dry=clamp(-1.-e.x,0.,1.),kd=floor(e.y+.01);bool fl=fract(e.y+.01)>.25;vec2 k=abs(q);float R=fl?pow(dot(pow(k,vec2(8.)),vec2(1.)),.125):length(q),aa=clamp(fwidth(R),.02,.6)*.75,s=fl?q.x:q.y,z=p.z;
          float ed=1.-smoothstep(1.-aa,1.+aa,R),n,v=vn(P*36.)-.5;
          if(kd<.5){n=.6*n1(s*4.5+z)+.4*n1(s*15.+z*1.7)+v*.34;return ed*smoothstep(dry*1.18-.16,dry*1.18+.02,n);}
          if(kd<1.5){n=vn(P*330.)*.5+vn(P*130.)*.32+n1(s*7.+z)*.18;return ed*(1.-.25*k.y*k.y)*smoothstep(.30+dry*.4,.44+dry*.4,n);}
          if(kd<2.5){n=h(floor(P.xy*400.)+floor(P.z*400.)*31.,3.)*.34+vn(P*260.)*.42+vn(P*80.)*.24;return ed*(1.-.45*R*R)*.62*smoothstep(.34+dry*.3,.62+dry*.3,n);}
          if(kd<3.5){n=.5*n1(s*19.+z)+.5*n1(s*47.+z*2.1)+v*.3;return ed*smoothstep(dry*1.1-.10,dry*1.1+.05,n+.12*(1.-k.x));}
          if(kd<4.5){n=vn(P*230.)*.42+vn(P*70.)*.4+.18*n1(s*5.+z);return ed*smoothstep(dry*.95-.12,dry*.95+.05,n);}
          return ed*.8*smoothstep(.25,.5,n1(s*3.+z)*.5+vn(P*200.)*.5);}
        void main(){vec2 gq=uWp>.5?px:gl_FragCoord.xy;if(e.x<-.5){vec3 Q=uWo+uWx*gq.x+uWy*gq.y;float a=nib(Q)*(1.-exp(-p.x));a*=uKn>uK0?kPass(Q,uWn):1.;if(uSee>.5)a*=air(lens(Q));if(a<.004)discard;a=min(a,1.);oC=vec4(uC*a*(1.-uE),a);vec3 m=uF;if(uD.w>.5)m=vec3(.5+.5*uF.x-.5*uF.z,m.y,clamp(dot(uD.xyz,vec3(px,1.)),0.,1.));oM=vec4(m*a*(1.-uE),a);return;}
          float l=length(q),f=exp(-.69*pow(l,p.y));if(f<.012)discard;vec2 gp=uWp>.5?px:gl_FragCoord.xy;vec3 P=uWo+uWx*gp.x+uWy*gp.y;float kp=uKn>uK0?kPass(P,uWn):1.;if(uSee>.5)kp*=air(lens(P));if(kp<.004)discard;
          // abanico real de una cap: anillo cargado, hueco y punto en el centro; en movimiento, el anillo deja los dos bordes oscuros
          f*=mix(1.,1.7*exp(-pow((l-.8)/(l<.8?.16:.3),2.))+e.y*exp(-pow(l/.2,2.))+.16,e.x);float t=p.x*f;vec2 i=floor(gp);float n=h(i,p.z),n2=h(floor(gp*.5),p.z+7.);
          // grano: cada píxel recibe gotas enteras con cierta probabilidad en vez de un velo uniforme
          float g=p.w*1.05;float drop=.22+.5*n2;float pr=clamp(t/drop,0.,1.);float a=mix(1.-exp(-t),step(n,pr)*max(drop,1.-exp(-t)),g*(1.-.55*f));
          a=clamp(a*kp+(h(i,p.z+3.)-.5)/255.,0.,1.);if(a<=0.)discard;
          oC=vec4(uC*a*(1.-uE),a);vec3 m=vec3(uF.x,clamp(uF.y+(n-.5)*.06,.04,1.),uF.z);if(uD.w>.5)m=vec3(.5+.5*uF.x-.5*uF.z,m.y,clamp(dot(uD.xyz,vec3(px,1.)),0.,1.));   // en el atlas: metal/neón juntos y profundidad
          oM=vec4(m*a*(1.-uE),a);}` });
    this.matErase = this.mat.clone(); this.matErase.uniforms = this.U; this.matErase.blendSrc = THREE.ZeroFactor; this.matErase.blendSrcAlpha = THREE.ZeroFactor;
    const UND = this.under_ = { blendSrc: THREE.OneMinusDstAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneMinusDstAlphaFactor, blendDstAlpha: THREE.OneFactor }; this.matUnder = Object.assign(this.mat.clone(), UND); this.matUnder.uniforms = this.U;   // por detrás del cristal manda la primera mano
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.cam = new THREE.Camera();
    // copia exacta de regiones entre lienzos (historial y deshacer)
    this.cU = { t0: { value: null }, t1: { value: null }, o: { value: new THREE.Vector2() } };
    const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.copyMesh = new THREE.Mesh(tri, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.cU, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      vertexShader: 'in vec3 position;void main(){gl_Position=vec4(position,1.);}', fragmentShader: `precision highp float;uniform sampler2D t0,t1;uniform vec2 o;${OUT}void main(){ivec2 p=ivec2(gl_FragCoord.xy+o);oC=texelFetch(t0,p,0);oM=texelFetch(t1,p,0);}` }));
    this.copyMesh.frustumCulled = false; this.copyScene = new THREE.Scene(); this.copyScene.add(this.copyMesh);
    // plantillas
    this.sU = { uT: this.U.uT, uD: this.U.uD, uTex: { value: null }, uR: { value: new THREE.Vector4() }, uA: { value: 0 }, uO: { value: 1 }, uF: { value: new THREE.Vector3(0, .6, 0) }, ...this.K, ...this.V };
    this.stMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.sU, ...PREMULT,
      vertexShader: 'in vec3 position;in vec2 uv;uniform mat3 uT;uniform vec4 uR;uniform float uA;out vec2 v,px;void main(){v=uv;float c=cos(uA),s=sin(uA);vec2 l=position.xy*uR.zw;px=uR.xy+mat2(c,s,-s,c)*l;vec3 h=uT*vec3(px,1.);gl_Position=vec4(h.xy,0.,h.z);}',
      fragmentShader: `precision highp float;in vec2 v,px;uniform vec4 uD;uniform sampler2D uTex;uniform float uO,uWp;uniform vec3 uF,uWo,uWx,uWy,uWn;${OUT}${KMASK}${AIR}void main(){vec4 t=texture(uTex,v);vec2 gp=uWp>.5?px:gl_FragCoord.xy;vec3 P=uWo+uWx*gp.x+uWy*gp.y;t.a*=uO*(uKn>uK0?kPass(P,uWn):1.);if(uSee>.5)t.a*=air(lens(P));if(t.a<.01)discard;oC=vec4(t.rgb*t.a,t.a);vec3 m=uF;if(uD.w>.5)m=vec3(.5,uF.y,clamp(dot(uD.xyz,vec3(px,1.)),0.,1.));oM=vec4(m*t.a,t.a);}` }));
    this.stMesh.frustumCulled = false; this.stScene = new THREE.Scene(); this.stScene.add(this.stMesh);
  }

  // ── Leyes de la lata ────────────────────────────────────────────────────
  // Cerca: línea estrecha y cargada. Lejos: ancha, con niebla y cada vez más transparente.
  // La lata echa siempre el mismo caudal: repartido en una línea más ancha cubre menos (y a más velocidad también, ver curve).
  // Medido en videos de NY Fat y Pink Dot: a 2,5 cm es opaca; abierta a 12 cm deja ver el muro y se marcan los dos bordes.
  law(d) {
    if (this.cap.nib) return { w: this.cap.n * (this.p.nw || 1), tau: 6, hard: 14, grain: 0, hollow: 0, core: 0 };
    const c = this.cap, k = d / .10, w0 = widthAt(c, d) * Math.max(1, d / .4) ** .7, w = w0 * this.p.width * this.paint.press ** .5, full = .18 * c.b;
    const fade = Math.min(1.15, Math.pow(full / w0, 1.45 * this.p.opDist * (w0 > full ? 1 : .2)));
    return { w, tau: c.tau * 1.25 * fade * this.p.flow * this.paint.press ** .5 * this.paint.load * this.press, hard: clamp(c.hard * Math.pow(k, -.38), 1.9, 9), grain: clamp(c.grain * .8 * Math.pow(k, .3) * (c.spat > 1 ? 1 : .06 + .94 * Math.max(smooth(.2, .6, d), this.heat * .8)), 0, .95), hollow: (c.ring || 0) * smooth(.3, 1.05, k), core: (c.core || 0) * (.75 + .6 * smooth(1, 3.2, k)) };
  }

  get scale() { return this.p.width * this.paint.press ** .5; }
  distFor(w) { return this.cap.nib ? this.p.dist : distAt(this.cap, w / this.scale); }
  // diámetro del flare: el de cada cap, sea cual sea la distancia de la lata
  flareTo(w0, F = this.p.flare) { return this.cap.nib ? w0 : Math.max(w0 * 1.2, this.cap.fl * this.scale * (.4 + .6 * F)); }

  // cuánto se puede abrir la línea desde un grosor dado
  room(w0) { return this.cap.nib ? 0 : Math.max(0, Math.min(this.flareTo(w0), this.cap.b * this.scale * 1.02) - w0); }
  begin(surf, x, y) {
    this.commit(); this.surf = surf; surf.alloc?.(this.r);
    this.on = true; this.flick = null; this.t0 = this.now; this.hold = 0; this.soft = 0; const wB = widthAt(this.cap, this.p.dist) * this.scale; this.open = !this.p.erase && (this.pulling || (this.p.flareMode === 'in' || this.p.flareMode === 'both') && this.p.flare > .02) ? this.room(wB) : 0; this.heat = 0; this.sid = Math.random() * 800 | 0; this.redoList.forEach(e => this.free(e)); this.redoList = []; this.tidy();
    this.rec = new Map();
    this.f = { x, y }; this.tg = { x, y }; this.prev = { x, y }; this.mid = { x, y }; this.vx = this.vy = 0; this.w = 0; this.dir = null; this.dE = this.open > .001 ? Math.max(this.p.dist, this.distFor(wB + this.open)) : this.p.dist * .92; this.left = 0; this.mist = 0; this.len = 0; this.dry = 0;
    if (this.cap.spat > 1 && !this.p.erase) this.spit(x, y);
  }
  // el trazo pasa a otro plano (una columna, un escalón, el borde de un muro) sin cortarse
  rebase(to) {
    const a = this.surf; if (a === to) return; this.use(this.tint()); this.flush(); to.alloc?.(this.r); const c = q => to.toPx(a.toWorld(q.x, q.y), {});
    this.f = c(this.f); this.tg = c(this.tg); this.prev = c(this.prev); this.mid = c(this.mid); const V = a.u.clone().multiplyScalar(this.vx).addScaledVector(a.v, this.vy); const k = a.lens && to.lens ? to.D / a.D : 1; this.vx = V.dot(to.u) * k; this.vy = V.dot(to.v) * k; if (!to.lens) this.dir = null; to.hit ||= a.hit; this.surf = to;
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
    if (this.cap.nib) return this.rub(nx, ny, h, v);
    // una línea a ritmo normal sale limpia; niebla y gotas aparecen al insistir en el mismo sitio
    this.heat = clamp(this.heat + (v < .12 ? h * .9 : -h * 5), 0, 1);
    // muñeca: al acelerar, la lata se separa sola del muro
    const wrist = 1 + this.p.wrist * this.cap.flare * 1.25 * Math.pow(clamp(v / 4.2, 0, 1), 1.35), d0 = clamp(this.p.dist * wrist + this.hold, .012, 1.3);
    // flare en pleno trazo: el grosor crece (o se cierra) en línea recta con lo recorrido, y eso deja una cuña
    const wB = widthAt(this.cap, d0) * this.scale, max = this.room(wB), slope = .1 + .2 * this.p.flare; this.open = this.pulling ? Math.min(max, this.open + h * (.03 + v * slope)) : Math.max(0, Math.min(this.open, max * 1.5) - h * (.02 + v * slope * 1.25));
    const d = this.open > .0005 ? Math.max(d0, this.distFor(wB + this.open)) : d0;
    this.dE += (d - this.dE) * (1 - Math.exp(-h / .055));
    const open = Math.min(1, (this.now - this.t0 + .012) / .045);
    f.x = nx; f.y = ny; const m = { x: (this.prev.x + nx) / 2, y: (this.prev.y + ny) / 2 };
    this.curve(this.mid, this.prev, m, h, this.dE, valve * open, 1); this.prev = { x: nx, y: ny }; this.mid = m; this.now += h; this.live.v = v;
  }
  // ── Contacto: marcadores, mops, tizas y rodillos ───────────────────────
  rub(nx, ny, h, v) {
    const f = this.f, T = this.cap.nib; this.open += ((this.pulling ? 1 : 0) - this.open) * (1 - Math.exp(-h / .11)); f.x = nx; f.y = ny; const m = { x: (this.prev.x + nx) / 2, y: (this.prev.y + ny) / 2 };
    const dry = this.p.erase ? 0 : clamp(T.dry + T.fast * smooth(T.v0, T.v1, v) + T.use * this.len - .7 * this.open, 0, .96); this.dry += (dry - this.dry) * (1 - Math.exp(-h / .06));
    this.touchdown(this.mid, this.prev, m, h, v); this.prev = { x: nx, y: ny }; this.mid = m; this.now += h; this.live.v = v;
  }
  touchdown(a, c, b, h, v) {
    const s = this.surf, cap = this.cap, T = cap.nib, L = Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(b.x - c.x, b.y - c.y), flat = cap.flat || 1, w = this.law(0).w * (1 + .24 * this.open * T.soft) * (1 - .14 * T.soft * smooth(.5, 2.6, v)), r = Math.max(.7, w * s.ppm / 2); this.live.r = r / s.ppm; this.live.d = .012; this.live.op = 1; this.len += L / s.ppm;
    if (this.fall < .03) return; const step = Math.max(.6, r * Math.min(.22, flat * .8)), n = Math.max(1, Math.min(180, Math.ceil(L / step))), ang = flat < 1 ? this.p.angle * Math.PI / 180 : this.dir || 0; this.shape = [-1 - this.dry, T.k + (flat < 1 ? .5 : 0)];
    for (let i = 0; i < n; i++) { const t = (i + 1) / n, u = 1 - t; this.dab(u * u * a.x + 2 * u * t * c.x + t * t * b.x, u * u * a.y + 2 * u * t * c.y + t * t * b.y, r, 6 * this.fall * this.fall, ang, flat, 14, 0); }
    if (this.p.erase || !T.drip) return; const q = h * T.drip * this.p.drips * 1.5 * (.8 + 5 * this.open * (T.sq || 1)) * this.fall;
    if (Math.random() < q) this.run(b.x, b.y, r * (flat < 1 ? .7 : 1), T.dw * (1 + .35 * this.open), T.dl * (1 + .4 * this.open));
  }
  curve(a, c, b, h, d, valve, widthMul) {
    const L = Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(b.x - c.x, b.y - c.y), s = this.surf, l = this.law(d), r = Math.max(.6, l.w * widthMul * s.ppm / 2), cap = this.cap;
    const flat = cap.flat || 1, step = Math.max(.7, r * flat * (l.hollow > .3 ? .1 : .16)); this.live.r = r / s.ppm; this.live.d = d; this.live.op = 1 - Math.exp(-l.tau * .9);
    // carga total del tramo: por recorrido (línea constante) + por tiempo (si te paras, se acumula)
    // a más velocidad, menos pintura por centímetro; parado, se acumula según el tamaño del abanico
    const v = L / h / s.ppm, sp0 = clamp(Math.pow(1.4 / Math.max(v, .15), .7), .5, 2.2), idle = 1 - smooth(.08, .45, v), sh = this.shape = [l.hollow * (1 - .3 * idle) * (1 - .7 * this.soft), l.core * (.1 + 1.2 * idle)], total = valve * this.fall * l.tau * (1 + .35 * l.hollow) * (L / r * .82 * sp0 / Math.pow(flat, .55) + h * idle * Math.min(5.5, .8 / Math.max(.02, l.w)));
    this.left += L; const n = Math.max(1, Math.min(120, Math.ceil(L / step))), dens = total / n, ang = (this.p.angle) * Math.PI / 180;
    for (let i = 0; i < n; i++) { const t = (i + .5 + (Math.random() - .5) * .2) / n, u = 1 - t, x = u * u * a.x + 2 * u * t * c.x + t * t * b.x, y = u * u * a.y + 2 * u * t * c.y + t * t * b.y; this.dab(x, y, r, dens, cap.flat ? ang : 0, flat, l.hard, l.grain); }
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
    const s = this.surf, sn = s.lens ? s.hit?.n : s.n; if (this.p.drips <= 0 || !sn) return; const gm = Math.sqrt(Math.max(0, 1 - sn.y * sn.y)); if (gm < .35 || sn.y < -.5) return; const w = s.lens ? s.on(x, y) : s.toWorld(x, y), k = Math.round(w.x / .025) + ',' + Math.round(w.y / .025) + ',' + Math.round(w.z / .025), c = this.wet.get(k) || { a: 0, t: this.now }; if (this.wet.size > 6000) this.wet.clear(); this.wet.set(k, c);
    c.a = c.a * Math.exp(-(this.now - c.t) * .45) + Math.min(amt, 2.2); c.t = this.now; const th = 15 / (this.p.drips * 1.4 * this.cap.drip);
    if (c.a > th && Math.random() < h * 26) { c.a *= .5; this.run(x, y, r, this.cap.dw, this.cap.dl); }
  }
  // un chorreo que nace en el borde de abajo y corre hacia donde cae el plano
  run(x, y, r, wide = 1, long = 1) {
    { let gl = false, t = this.surf, X = x + clamp(gauss() * .45, -.9, .9) * r, Y = y - r * (this.cap.nib ? .72 : .3); const s = t; if (s.lens) { const q = this.probe?.(s.E, s.ray(X, Y)); if (!q) return; t = q.s; X = q.x; Y = q.y; gl = !!q.glass; } const n = t.n; if (!n || n.y < -.5) return; const gm = Math.sqrt(Math.max(0, 1 - n.y * n.y)); if (gm < .35) return; const gx = -t.u.y / gm, gy = -t.v.y / gm; if (Math.hypot(gx, gy) < .2) return; this.drips.push({ s: t, gx, gy, x: X, y: Y, go: 0, v: (.05 + Math.random() * .09) * gm * long ** .6, w: (.0014 + Math.random() * .0016) * t.ppm * (1 + this.p.width * .15) * wide, life: .35 + Math.random() * 1.6 * Math.max(.2, this.p.drips) * long, t: 0, wob: Math.random() * 9, gl, c: this.colorKey() }); if (this.drips.length > 80) this.drips.shift(); }
  }
  spit(x, y) { this.shape = [0, 0]; const n = this.cap.spat * 3 | 0; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = this.live.r * this.surf.ppm * (1 + Math.random() * 2); this.dab(x + Math.cos(a) * q, y + Math.sin(a) * q, (.8 + Math.random() * 1.6) * this.surf.ppm / 400, 1.4, 0, 1, 6, 0); } }

  end() {
    if (!this.on) return; this.on = false; if (this.cap.nib) { this.closing = true; return; } const v = Math.hypot(this.vx, this.vy);
    // flare de salida, como en un muro de verdad: la línea se abre recta y poco a poco, en proporción a su grosor,
    // y la mano frena hasta dejar la cabeza redonda con su anillo y su punto.
    if (!this.p.erase && this.p.flare > .02 && v > .35 && this.p.flareMode !== 'off' && this.p.flareMode !== 'in') {
      const F = this.p.flare, w0 = this.live.r * 2, needle = this.p.flareMode === 'needle'; let V = Math.min(v, 3.4), T = .1 + .24 * F, w1 = w0;
      // la mano sigue recta y se aleja: cuanto más rápido el gesto, más larga y más abierta la cuña
      if (!needle) { const L = clamp(V * (.08 + .12 * F), .03, .45); w1 = Math.min(this.flareTo(w0), w0 + L * (.26 + .26 * F)); T = L / (V * .767); }
      this.flick = { t: 0, T, v: V, dir: Math.atan2(this.vy, this.vx), w: this.w, d0: this.dE, w0, w1 }; }
    else this.tail();
  }
  tail() { if (this.f) this.curve(this.mid, this.prev, { ...this.f }, 1 / 240, this.dE, .6, 1); this.closing = true; }
  runFlick(dt) {
    const k = this.flick, n = Math.max(1, Math.ceil(dt * 300)), h = dt / n, s = this.surf;
    for (let i = 0; i < n && this.flick; i++) {
      k.t += h; const q = k.t / k.T; if (q >= 1) { this.flick = null; this.closing = true; break; }
      const needle = this.p.flareMode === 'needle', go = needle ? 1 - q * .4 : 1 - q * q * .7; k.dir += k.w * h * (1 - q) * (needle ? .8 : .55); const sp = k.v * go, nx = this.f.x + Math.cos(k.dir) * sp * h * s.ppm, ny = this.f.y + Math.sin(k.dir) * sp * h * s.ppm;
      k.L = (k.L || 0) + sp * h; const m = { x: (this.prev.x + nx) / 2, y: (this.prev.y + ny) / 2 }, w = k.w0 + (k.w1 - k.w0) * Math.min(1, k.L / (k.v * k.T * .767)) ** 1.25, openD = Math.max(k.d0, this.distFor(w)), wide = w / this.law(openD).w; this.soft = smooth(.35, .95, q);
      this.curve(this.mid, this.prev, m, h, needle ? k.d0 : openD, needle ? 1 - q ** 4 : 1 - .9 * smooth(.45, 1, q), needle ? Math.max(.06, 1 - q) : wide); this.prev = { x: nx, y: ny }; this.mid = m; this.f = { x: nx, y: ny }; this.now += h;
    }
  }

  dab(x, y, r, dens, ang, flat, hard, grain) {
    if (this.count >= MAX) this.flush(); const i = this.count++ * 4, A = this.A, B = this.B, e = r * Math.pow(6.2, 1 / hard) + 3;
    A[i] = x; A[i + 1] = y; A[i + 2] = r; A[i + 3] = dens; B[i] = ang; B[i + 1] = flat; B[i + 2] = hard; B[i + 3] = this.shape[0] < 0 ? this.sid | 0 : ((this.sid | 0) + (this.now * 12 | 0) * 7 + (Math.random() * 6 | 0)) % 900 + Math.min(.95, grain); this.D[i / 2] = this.shape[0]; this.D[i / 2 + 1] = this.shape[1];
    const b = this.bb; { if (x - e < b[0]) b[0] = x - e; if (y - e < b[1]) b[1] = y - e; if (x + e > b[2]) b[2] = x + e; if (y + e > b[3]) b[3] = y + e; }
  }
  // la tinta de los marcadores seca distinto que el spray, y el rayador no lleva tinta
  tint() { const p = this.paint, T = this.cap?.nib; return T ? { ...p, rgb: T.ink || p.rgb, m: T.ink ? 0 : p.m, r: p.m ? p.r : T.rough, n: T.ink ? 0 : p.n } : p; }
  colorKey() { const p = this.tint(); return { rgb: [...p.rgb], m: p.m, r: p.r, n: p.n }; }
  use(c) { this.U.uC.value.set(...c.rgb); this.U.uF.value.set(c.m, c.r, c.n); }
  flush() {
    if (!this.count) return; const n = this.count * 4;
    for (const at of [this.aA, this.aB, this.aD]) { at.clearUpdateRanges(); at.addUpdateRange(0, at === this.aD ? n / 2 : n); at.needsUpdate = true; }
    this.mesh.geometry.instanceCount = this.count; this.mesh.material = this.p.erase && !this.dripping ? this.matErase : this.mat; this.U.uE.value = this.p.erase && !this.dripping ? 1 : 0;
    this.nb = this.count; this.count = 0; this.splat(this.scene, this.p.erase && !this.dripping);
  }
  // dibuja el lote en cada lienzo que toca: el muro propio, los muros coplanares y las baldosas del resto
  splat(scene, erasing) {
    const s = this.surf, b = this.bb, W = this.world, T = this.U.uT.value, X = this.V; if (s.lens) return this.cast(scene, erasing); this.bb = [1e9, 1e9, -1e9, -1e9]; if (!(b[2] > b[0])) return; const kk = this.masks(s); X.uSee.value = 0; X.uWp.value = 0; if (s.n) X.uWn.value.copy(s.n);
    this.U.uD.value.w = 0; for (const q of W ? kk.length ? [...W.surfaces, ...kk] : W.surfaces : [s]) {
      let x0 = b[0], y0 = b[1], x1 = b[2], y1 = b[3]; if (q !== s) { if (q.n.dot(s.n) < .9) continue; const P = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => s.toWorld(...p)); if (Math.abs(P[0].clone().sub(q.o).dot(q.n)) > Math.max(q.depth, .3)) continue; const c = P.map(p => q.toPx(p, {})); x0 = Math.min(...c.map(p => p.x)); x1 = Math.max(...c.map(p => p.x)); y0 = Math.min(...c.map(p => p.y)); y1 = Math.max(...c.map(p => p.y)); }
      if (x1 <= 0 || y1 <= 0 || x0 >= q.W || y0 >= q.H || (erasing && !q.rt)) continue; q.alloc(this.r);
      this.K.uK0.value = q.S ? kk.indexOf(q) + 1 : 0; this.onto(q); if (q === s) T.set(2 / q.W, 0, -1, 0, 2 / q.H, -1, 0, 0, 1); else { const o = q.toPx(s.o, {}), k = q.ppm / s.ppm, uu = s.u.dot(q.u) * k, vu = s.v.dot(q.u) * k, uv = s.u.dot(q.v) * k, vv = s.v.dot(q.v) * k; T.set(uu * 2 / q.W, vu * 2 / q.W, o.x * 2 / q.W - 1, uv * 2 / q.H, vv * 2 / q.H, o.y * 2 / q.H - 1, 0, 0, 1); }
      this.touch(q, x0, y0, x1, y1); this.draw(scene, q.rt); q.uniforms.uPOn.value = 1; q.dirty = true;
    }
    this.K.uK0.value = 0; const A = W?.atlas; if (A && this.glass) this.tilesOn(A, A.cover(s, b, erasing ? null : this.copy, W.light && ((t, c) => W.light(t, c)), 6), scene, s, erasing ? 0 : 1); if (!A || (!s.free && b[0] >= 0 && b[1] >= 0 && b[2] <= s.W && b[3] <= s.H)) return;
    const list = A.cover(s, b, erasing ? null : this.copy, W.light && ((t, c) => W.light(t, c))); if (A.full) { A.full = false; this.onfull?.(); } this.tilesOn(A, list, scene, s, 0);
  }
  tilesOn(A, list, scene, s, under) {
    if (!list.length) return; const X = this.V, T = this.U.uT.value, keep = this.mesh.material; if (under) this.mesh.material = this.matUnder; for (const t of list) this.touchTile(A, t); X.uWp.value = 1; X.uWo.value.copy(s.o); X.uWx.value.copy(s.u).divideScalar(s.ppm); X.uWy.value.copy(s.v).divideScalar(s.ppm);
    const rt = A.rt; rt.scissorTest = true; list.forEach((t, i) => { this.mips(rt, i === list.length - 1); A.matrix(s, t, T); A.depth(s, t, this.U.uD.value); const e = T.elements; e[0] *= 2 / A.W; e[3] *= 2 / A.W; e[6] = e[6] * 2 / A.W - 1; e[1] *= 2 / A.H; e[4] *= 2 / A.H; e[7] = e[7] * 2 / A.H - 1; rt.scissor.set(t.x, t.y, A.tile, A.tile); this.draw(scene, rt); A.dirty.add(t.k); }); rt.scissorTest = false; rt.scissor.set(0, 0, A.W, A.H); this.mesh.material = keep;
  }
  onto(q, z = 0) { const X = this.V; X.uWo.value.copy(q.o).addScaledVector(q.n, z); X.uWx.value.copy(q.u).divideScalar(q.ppm); X.uWy.value.copy(q.v).divideScalar(q.ppm); X.uWn.value.copy(q.n); }
  trace(o, d, far) { const t = this.tr ||= Object.assign(new THREE.Raycaster(), { firstHitOnly: true }); t.far = far; t.ray.origin.copy(o); t.ray.direction.copy(d); return t.intersectObjects(this.world.solid, false)[0] || null; }
  // ── Proyección ──────────────────────────────────────────────────────────
  // el lote se reparte por todo lo que se ve bajo el abanico: muros principales y baldosas del resto, con su relieve real
  cast(scene, erasing) {
    const L = this.surf, b = this.bb, W = this.world, X = this.V, K = this.K, A0 = W?.atlas; if (A0) A0.epoch++; const U = this.U, T = U.uT.value, nb = this.nb; this.nb = 0; this.bb = [1e9, 1e9, -1e9, -1e9]; if (!(b[2] > b[0]) || !W?.solid) return;
    const Dm = Math.max(L.D, L.hit?.d || 0, L.per ? this.far || 0 : 0), R1 = L.per ? Dm * 1.3 + .45 : L.D * 1.75, R2 = L.per ? Dm * 1.7 + 1.1 : L.D * 2, G = (this.gather ||= new Gather()).run(W, L, b, L.per ? .03 : 0, R2); if (!G.n) return; this.sight(G, R1, R2);
    const cards = this.masks(L), n = K.uKn.value, spray = this.mesh.material, bumpy = []; U.uD.value.w = 0; X.uWp.value = 0;
    for (const q of [...W.surfaces, ...cards]) {
      if (erasing && !q.rt) continue; const deep = !q.S && q.z1 > -8, z = deep ? (q.z0 + q.z1) / 2 : 0; if (!q.S && !deep) continue; const f = G.rect(q, z); if (!f || this.glimpse(q, f, L, G) == null) continue; q.alloc(this.r);
      if (deep && q.z1 - q.z0 > .005) { for (const v of [q.z0, q.z1]) { const g = G.rect(q, v); if (g) for (let i = 0; i < 4; i++) f.r[i] = Math[i < 2 ? 'min' : 'max'](f.r[i], g.r[i]); } bumpy.push([q, f.r]); continue; } X.uTol.value = .03 + (q.S ? .05 : q.depth * .5); K.uK0.value = q.S ? cards.indexOf(q) + 1 : 0; this.onto(q, z); homography(T, L, q, z);
      this.touch(q, f.r[0] - 3, f.r[1] - 3, f.r[2] + 3, f.r[3] + 3); this.draw(scene, q.rt); q.uniforms.uPOn.value = 1; q.dirty = true;
    }
    K.uK0.value = 0; const A = W.atlas, list = [], light = W.light && ((t, c) => W.light(t, c));
    for (const o of G.cells.values()) { if (nb && !this.under(o.r, nb)) continue; if (!A.tiles.has(o.k) && !A.cold.has(o.k) && (erasing || o.ar < o.far || !G.sees(o))) continue; const t = A.get(o.a, o.c, this.copy, light); if (t) list.push(t); }
    if (A.full) { A.full = false; this.onfull?.(); } X.uSee.value = 0; if (!list.length && !bumpy.length) return;
    // primero en un lienzo intermedio, visto desde el ojo; después, de ahí a cada baldosa
    const w = b[2] - b[0], h = b[3] - b[1], k = Math.min(1, LAY / w, LAY / h), pw = Math.max(1, Math.ceil(w * k)), ph = Math.max(1, Math.ceil(h * k)), r = this.r, y = this.sheet(), was = r.getRenderTarget(), al = r.getClearAlpha();
    y.viewport.set(0, 0, pw, ph); y.scissor.set(0, 0, pw, ph); y.scissorTest = true; r.setRenderTarget(y); r.setClearColor(0, 0); r.clear(); r.setRenderTarget(was); r.setClearAlpha(al); T.set(2 / w, 0, -b[0] * 2 / w - 1, 0, 2 / h, -b[1] * 2 / h - 1, 0, 0, 1); K.uKn.value = 0; X.uWo.value.copy(L.toWorld(b[0], b[1])); X.uWx.value.copy(L.u).divideScalar(L.ppm * k); X.uWy.value.copy(L.v).divideScalar(L.ppm * k); this.mesh.material = this.mat; this.draw(scene, y); this.mesh.material = spray; K.uKn.value = n;
    this.lay(A, list, L, b, k, pw, ph, erasing, nb > 0); for (const [q, r] of bumpy) this.drape(q, r, erasing); X.uSee.value = 0;
  }
  // La gráfica no termina de preparar un efecto hasta que dibuja algo con él. Aquí cada uno dibuja una vez en un lienzo de 4 × 4 que nadie ve,
  // y queda reservado el sitio para deshacer: el primer trazo ya lo encuentra todo listo
  debut() {
    const A = this.world?.atlas, n = this.nul ||= new THREE.WebGLRenderTarget(4, 4, { count: 2, depthBuffer: false, generateMipmaps: false }), one = (scene, mesh, l) => { const m = mesh.material, g = mesh.geometry, c = g.instanceCount; if (g.isInstancedBufferGeometry) g.instanceCount = 1; for (const q of l) if (q) { mesh.material = q; this.draw(scene, n); } mesh.material = m; g.instanceCount = c; };
    for (const a of [this.aA, this.aB, this.aD]) a.array.fill(0, 0, 4); one(this.scene, this.mesh, [this.mat, this.matErase, this.matUnder]); one(this.stScene, this.stMesh, [this.stMesh.material]);
    if (this.tM) { this.iT.array.fill(0, 0, 4); this.iC.array.fill(0, 0, 4); this.tU.uLz.value.set(0, 0); one(this.tScene, this.tM, [this.tP, this.tE, this.tB]); } if (this.qM) one(this.qS, this.qM, [this.qP, this.qE]);
    const z = this.zero.rt; this.blit(z, n, 0, 0, 0, 0, 1, 1); this.blit(z, n, 0, 0, 0, 0, 1, 1, 2); one(this.copyScene, this.copyMesh, [this.low]); this.copyTo(z, n, 0, 0, 0, 0, 1, 1); this.copyAll(); A?.debut(); for (const k of new Set([512, A?.tile || 512])) this.give(this.take(k));
  }
  // prepara programas y lienzos antes del primer trazo, sin pintar nada
  sheet() { return this.layer ||= new THREE.WebGLRenderTarget(LAY, LAY, { count: 2, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); }
  prep(L) {
    const W = this.world, A = W?.atlas; if (!A || this.on) return; const was = this.surf, had = new Set(A.tiles.keys()), dirty = W.surfaces.map(s => s.dirty); this.surf = L; this.nb = 0; this.mesh.geometry.instanceCount = 0;
    for (const m of [this.mat, this.matErase]) { this.bb = [-140, -140, 140, 140]; this.mesh.material = m; this.cast(this.scene, false); } this.sheet(); this.lay(A, [], L, [0, 0, 1, 1], 1, 1, 1, true, false); this.tM.geometry.instanceCount = 0; for (const s of W.surfaces) bump(s, W.solid, this.r); const near = W.surfaces.find(s => s.rt) || L.hit?.s; if (near?.w && near.uniforms) { near.alloc(this.r); this.tU.uLz.value.set(0, 0); for (const e of [true, false]) this.drape(near, [0, 0, 1, 1], e); } W.surfaces.forEach((s, i) => { s.dirty = dirty[i]; }); for (const k of [...A.tiles.keys()]) if (!had.has(k)) A.drop(A.tiles.get(k)); this.mesh.material = this.mat; this.debut(); this.surf = was; this.bb = [1e9, 1e9, -1e9, -1e9]; this.V.uSee.value = 0;
  }
  lay(A, list, L, b, k, pw, ph, erasing, near) {
    const X = this.V, y = this.layer; if (!this.tM) {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.iT = new THREE.InstancedBufferAttribute(new Float32Array(4 * 64), 4).setUsage(THREE.DynamicDrawUsage); this.iC = new THREE.InstancedBufferAttribute(new Float32Array(4 * 64), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('at', this.iT); g.setAttribute('ac', this.iC); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
      const u = this.tU = { uG: { value: null }, uLa: { value: null }, uLm: { value: null }, uLs: { value: new THREE.Vector4() }, uLz: { value: new THREE.Vector2() }, uAs: { value: new THREE.Vector2() }, uTs: { value: new THREE.Vector3() }, uNr: { value: 1 }, uE: this.U.uE, ...this.K, ...this.V };
      const mk = o => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, ...PREMULT, ...o,
        vertexShader: 'precision highp float;in vec3 position;in vec4 at,ac;uniform vec2 uAs;uniform vec3 uTs;out vec2 ft;flat out vec4 it,ic;void main(){ft=position.xy*uTs.x;it=at;ic=ac;gl_Position=vec4((at.xy+ft)*2./uAs-1.,0.,1.);}',
        fragmentShader: `precision highp float;in vec2 ft;flat in vec4 it,ic;uniform sampler2D uG,uLa,uLm;uniform vec4 uLs;uniform vec2 uLz;uniform vec3 uTs;uniform float uNr;${OUT}${KMASK}${AIR}
          float h(vec2 p){vec3 k=fract(vec3(p.xyx)*.1031);k+=dot(k,k.yzx+33.33);return fract((k.x+k.y)*k.z);}
          void main(){ivec2 f=ivec2(floor(ft));vec4 g=texelFetch(uG,ivec2(it.zw)+f,0);vec3 N=g.yzw;if(dot(N,N)<.1)discard;int e=int(ic.x+.5)/2,i=e==0?2:0,j=e==1?2:1;vec2 m=((vec2(f)+.5-uTs.y)/uTs.z+ic.yz)*${TS.toFixed(2)};vec3 q;q[i]=m.x;q[j]=m.y;q[e]=(g.x+ic.w)/${DZ}.;vec3 P=q-vec3(${OFF});
            vec3 l=lens(P);vec2 p=(l.xy*uLs.x-uLs.yz)*uLs.w;if(any(lessThan(p,vec2(0.)))||any(greaterThanEqual(p,uLz)))discard;float k=air(l);if(k<.004)discard;k*=smoothstep(.0,.10,uLr.z>.5?dot(N,normalize(uLe-P)):-dot(N,uLw));if(uKn>0)k*=kPass(P,N);
            vec4 c,s;if(uNr>.5){c=texelFetch(uLa,ivec2(p),0);s=texelFetch(uLm,ivec2(p),0);}else{vec2 v=clamp(p,vec2(.5),uLz-.5)/${LAY}.;c=textureLod(uLa,v,0.);s=textureLod(uLm,v,0.);}
            c*=k;s*=k;if(c.a<.002)discard;float d=clamp(1.+(h(gl_FragCoord.xy+p)-.5)/(255.*c.a),0.,1./c.a);c*=d;s*=d;oC=c;oM=vec4(.5*c.a+.5*s.r-.5*s.b,s.g,clamp((g.x+1.)/3.,0.,1.)*c.a,c.a);}` });
      this.tP = mk({}); this.tE = mk({ blendSrc: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor }); this.tB = mk(this.under_); this.tM = new THREE.Mesh(g, this.tP); this.tM.frustumCulled = false; this.tScene = new THREE.Scene(); this.tScene.add(this.tM);
    }
    const u = this.tU, r = this.r; u.uLa.value = y.textures[0]; u.uLm.value = y.textures[1]; u.uLs.value.set(L.ppm * (L.per ? L.D : 1), b[0], b[1], k); u.uLz.value.set(pw, ph); u.uTs.value.set(A.tile, A.gut, A.inner); u.uNr.value = near ? 1 : 0; X.uSee.value = 1; X.uTol.value = .022; const back = list.filter(t => t.a > 5), jobs = [], cutUp = (l, m) => { for (let s = 0; s < l.length; s += 48) jobs.push([l.slice(s, s + 48), m]); };
    cutUp(back.length ? list.filter(t => t.a < 6) : list, erasing ? this.tE : this.tP); cutUp(back, erasing ? this.tE : this.tB);   // el relieve guarda 64 baldosas: se reparte si hay más
    for (const [n, [part, mat]] of jobs.entries()) {
      this.tM.material = mat; const a = this.iT.array, c = this.iC.array; part.forEach((t, i) => { this.touchTile(A, t); const g = A.relief(t, this.world.solid), [p, q] = PLANE[t.a]; a.set([t.x, t.y, g.x, g.y], i * 4); c.set([t.a % 6, t.c[p], t.c[q], t.c[AX(t.a)]], i * 4); A.dirty.add(t.k); }); this.copyAll();
      this.iT.needsUpdate = this.iC.needsUpdate = true; this.tM.geometry.instanceCount = part.length; u.uG.value = A.gA.texture; u.uAs.value.set(A.W, A.H); this.mips(A.rt, n === jobs.length - 1); this.draw(this.tScene, A.rt);
    }
  }
  // el mismo lienzo intermedio sobre un muro con relieve
  drape(q, b, erasing) {
    const u = this.tU, X = this.V; if (!this.qM) {
      Object.assign(u, { uH: { value: null }, uHs: { value: new THREE.Vector2() }, uQr: { value: new THREE.Vector4() }, uQs: { value: new THREE.Vector2() } });
      const mk = o => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, ...PREMULT, ...o, vertexShader: 'precision highp float;in vec3 position;uniform vec4 uQr;uniform vec2 uQs;void main(){gl_Position=vec4(mix(uQr.xy,uQr.zw,position.xy)*2./uQs-1.,0.,1.);}',
        fragmentShader: `precision highp float;uniform sampler2D uLa,uLm,uH;uniform vec4 uLs;uniform vec2 uLz,uHs;uniform vec3 uWo,uWx,uWy,uWn;uniform float uNr;${OUT}${KMASK}${AIR}
          float h(vec2 p){vec3 k=fract(vec3(p.xyx)*.1031);k+=dot(k,k.yzx+33.33);return fract((k.x+k.y)*k.z);}
          float z(ivec2 i,ivec2 m){return texelFetch(uH,clamp(i,ivec2(0),m),0).r;}
          float up(vec2 g){ivec2 m=textureSize(uH,0)-1;vec2 t=g*uHs-.5;ivec2 i=ivec2(floor(t));vec2 f=t-vec2(i);vec4 s=vec4(z(i,m),z(i+ivec2(1,0),m),z(i+ivec2(0,1),m),z(i+1,m));float a=min(min(s.x,s.y),min(s.z,s.w)),b=max(max(s.x,s.y),max(s.z,s.w));if(b<-50.)return b;if(b-a<.02)return mix(mix(s.x,s.y,f.x),mix(s.z,s.w,f.x),f.y);float c=f.x<.5?(f.y<.5?s.x:s.z):(f.y<.5?s.y:s.w);return c<-50.?b:c;}
          void main(){vec2 g=gl_FragCoord.xy;float e=up(g);if(e<-50.)discard;vec3 P=uWo+uWx*g.x+uWy*g.y+uWn*e,l=lens(P);vec2 p=(l.xy*uLs.x-uLs.yz)*uLs.w;if(any(lessThan(p,vec2(0.)))||any(greaterThanEqual(p,uLz)))discard;float k=air(l);if(k<.004)discard;if(uKn>0)k*=kPass(P,uWn);
            vec4 c,s;if(uNr>.5){c=texelFetch(uLa,ivec2(p),0);s=texelFetch(uLm,ivec2(p),0);}else{vec2 v=clamp(p,vec2(.5),uLz-.5)/${LAY}.;c=textureLod(uLa,v,0.);s=textureLod(uLm,v,0.);}
            c*=k;s*=k;if(c.a<.002)discard;float d=clamp(1.+(h(g+p)-.5)/(255.*c.a),0.,1./c.a);oC=c*d;oM=s*d;}` });
      this.qP = mk({}); this.qE = mk({ blendSrc: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor }); this.qM = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)).setIndex([0, 1, 2, 0, 2, 3]), this.qP); this.qM.frustumCulled = false; this.qS = new THREE.Scene(); this.qS.add(this.qM);
    }
    const t = bump(q, this.world.solid, this.r), r = [Math.max(0, Math.floor(b[0] - 2)), Math.max(0, Math.floor(b[1] - 2)), Math.min(q.W, Math.ceil(b[2] + 2)), Math.min(q.H, Math.ceil(b[3] + 2))]; if (r[2] <= r[0] || r[3] <= r[1]) return; u.uH.value = t.texture; u.uHs.value.set(t.width / q.W, t.height / q.H); u.uQr.value.fromArray(r); u.uQs.value.set(q.W, q.H); this.onto(q); X.uSee.value = 1; X.uTol.value = .025; this.qM.material = erasing ? this.qE : this.qP; this.touch(q, ...r); this.draw(this.qS, q.rt); q.uniforms.uPOn.value = 1; q.dirty = true;
  }
  // mapa de lo que se ve desde el ojo dentro del abanico
  sight(G, R1, R2) {
    const X = this.V, L = this.surf, r = this.r, [x0, y0, x1, y1] = G.tan; X.uLe.value.copy(L.E); X.uLu.value.copy(L.u); X.uLv.value.copy(L.v); X.uLw.value.copy(L.w); X.uLr.value.set(R1, R2, L.per); X.uLb.value.set(x0, y0, 1 / (x1 - x0), 1 / (y1 - y0)); X.uSee.value = 1;
    if (!this.zM) {
      this.zR = new THREE.WebGLRenderTarget(ZN, ZN, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: true, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); const g = new THREE.BufferGeometry(); this.zA = new THREE.BufferAttribute(G.soup, 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.zA); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
      this.zM = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...this.V, nf: { value: new THREE.Vector2() } }, vertexShader: 'precision highp float;in vec3 position;uniform vec3 uLe,uLu,uLv,uLw,uLr;uniform vec4 uLb;uniform vec2 nf;out float z;void main(){vec3 d=position-uLe;z=dot(d,uLw);float h=mix(1.,z,uLr.z);vec2 p=(vec2(dot(d,uLu),dot(d,uLv))-uLb.xy*h)*uLb.zw;gl_Position=vec4(p*2.-h,uLr.z>.5?((nf.y+nf.x)*z-2.*nf.x*nf.y)/(nf.y-nf.x):2.*(z-nf.x)/(nf.y-nf.x)-1.,h);}', fragmentShader: 'precision highp float;in float z;layout(location=0) out vec4 o;void main(){o=vec4(z,0.,0.,1.);}' })); this.zM.frustumCulled = false; this.zS = new THREE.Scene(); this.zS.add(this.zM);
    }
    this.zM.material.uniforms.nf.value.set(G.near, G.far); this.zA.clearUpdateRanges(); this.zA.addUpdateRange(0, G.n * 9); this.zA.needsUpdate = true; this.zM.geometry.setDrawRange(0, G.n * 3); X.uZ.value = null;
    const was = r.getRenderTarget(), al = r.getClearAlpha(), ac = r.autoClear; r.autoClear = false; r.setRenderTarget(this.zR); r.setClearColor(0, 0); r.clear(); r.render(this.zS, this.cam); r.setRenderTarget(was); r.setClearAlpha(al); r.autoClear = ac; X.uZ.value = this.zR.texture;
  }
  // ¿cae alguna gota del lote en este rectángulo?
  under(R, nb) { const A = this.A, B = this.B, s = Math.max(1, nb / 90 | 0), min = this.live.r * this.surf.ppm * .35; for (let i = 0; i < nb; i += s) { const o = i * 4, r = A[o + 2]; if (r < min || A[o + 3] < .002) continue; const e = r * Math.pow(Math.log(A[o + 3] / .0018) / .69, 1 / B[o + 2]), x = Math.max(R[0] - A[o], 0, A[o] - R[2]), y = Math.max(R[1] - A[o + 1], 0, A[o + 1] - R[3]); if (x * x + y * y < e * e) return true; } return false; }
  // a qué profundidad está de verdad el muro ahí (relieve) o nada si queda tapado
  glimpse(q, f, L, G) {
    const H = L.hit; if (H?.s === q) return q.S ? 0 : clamp(H.p.clone().sub(q.o).dot(q.n), -q.depth, q.depth); const p = this.gp ||= new THREE.Vector3(), t = .03 + q.depth + (q.S ? .1 : 0);
    for (const v of [f.m, ...[.15, .5].flatMap(k => f.Q.map(v => v.map((c, i) => c + (f.m[i] - c) * k)))]) { const o = G.probe(...v); if (!o) continue; const c = L.per ? Math.max(.12, Math.abs(p.fromArray(v).sub(L.E).normalize().dot(q.n))) : Math.max(.12, Math.abs(L.w.dot(q.n))); if (o.z > o.s + t / c + .012 * o.z) continue; return q.S || o.s > 9e3 ? 0 : clamp(G.spot(o, p).sub(q.o).dot(q.n), -q.depth, q.depth); } return null;
  }
  // cartones pegados sobre este plano: cada uno recibe la pintura que le cae y tapa lo que tiene debajo
  setCards(list, tex) { this.cards = list; this.K.uKT.value = null; Object.defineProperty(this.K.uKT, 'value', { get: () => tex.value, set() {} }); }
  masks(s) { const K = this.K, l = (this.cards || []).filter(k => s.lens || (k.n.dot(s.n) > .85 && Math.abs(s.o.clone().sub(k.c).dot(k.n)) < .3)); K.uKn.value = l.length; K.uKe.value = .0009 + .006 * Math.min(.4, this.live.d); const row = (t, a, c) => t.set(a.x, a.y, a.z, -a.dot(c)); l.forEach((k, i) => { row(K.uKU.value[i], k.u, k.c); row(K.uKV.value[i], k.v, k.c); row(K.uKW.value[i], k.n, k.c); K.uKS.value[i].copy(k.S); K.uKP.value[i].copy(k.P); }); return l; }
  forget(t) { for (const L of [this.hist, this.redoList]) for (let i = L.length - 1; i >= 0; i--) { const e = L[i], gone = e.parts.filter(p => p.t === t); if (!gone.length) continue; gone.forEach(p => this.give(p.img)); e.parts = e.parts.filter(p => p.t !== t); e.bytes = this.size(e.parts); if (!e.parts.length) L.splice(i, 1); } if (this.rec) for (const [k, p] of this.rec) if (p.t === t) { this.give(p.img); this.rec.delete(k); } }
  mips(rt, v) { rt.textures.forEach(t => { t.generateMipmaps = v; }); }
  // antes de pintar por primera vez en un trozo, se guarda cómo estaba
  // (lo que estaba en blanco no se copia: comparte una textura vacía y así caben muchos más pasos)
  get zero() { if (!this.zr) { const n = Math.max(512, this.world?.atlas?.tile || 0), r = this.r, c = r.getRenderTarget(); this.zr = this.newRT(n, n); r.setRenderTarget(this.zr); r.setClearColor(0, 0); r.clear(); r.setRenderTarget(c); this.zi = { rt: this.zr, x: 0, y: 0 }; } return this.zi; }
  size(parts) { return parts.reduce((a, p) => a + (p.img === this.zi ? 0 : p.w * p.h * 8), 0); }
  touch(t, x0, y0, x1, y1) {
    const rec = this.rec, B = t.box; if (!this.budget) return; if (!rec) return t.grow(x0, y0, x1, y1); const G = 512; for (let j = Math.max(0, Math.floor(y0 / G)); j * G < Math.min(y1, t.H); j++) for (let i = Math.max(0, Math.floor(x0 / G)); i * G < Math.min(x1, t.W); i++) { const k = t.key + ':' + i + ',' + j; if (rec.has(k)) continue; const x = i * G, y = j * G, w = Math.min(G, t.W - x), h = Math.min(G, t.H - y), z = !B || x >= B[2] || y >= B[3] || x + w <= B[0] || y + h <= B[1], img = z ? this.zero : this.take(G); if (!z) this.copyTo(t.rt, img.rt, x, y, img.x, img.y, w, h); rec.set(k, { t, x, y, w, h, img, z }); } this.copyAll();
  }
  // el historial recuerda la baldosa, no su sitio en el atlas: puede haberse movido
  touchTile(A, t) { const rec = this.rec, k = '@' + t.k, z = !!t.nw; t.nw = false; if (!rec || !this.budget || rec.has(k)) return; const w = A.tile, img = z ? this.zero : this.take(w); if (!z) this.copyTo(A.rt, img.rt, t.x, t.y, img.x, img.y, w, w); t.ref = (t.ref || 0) + 1; rec.set(k, { t: A, tile: t, x: 0, y: 0, w, h: w, img, z }); }
  draw(scene, rt) { const r = this.r, c = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; r.setRenderTarget(rt); r.render(scene, this.cam); r.setRenderTarget(c); r.autoClear = ac; }
  update(dt) {
    if (!this.surf) return; if (this.flick) this.runFlick(dt); this.use(this.tint()); this.flush();
    if (!this.on) this.now += dt;
    if (this.drips.length) {
      const keep = this.surf; this.dripping = true; this.glass = false; this.shape = [0, 0]; let key = null;
      this.drips = this.drips.filter(d => { const s = d.s; if (key && (key !== d.c || this.surf !== s || this.glass !== d.gl)) this.flush(); key = d.c; this.glass = d.gl; this.surf = s; this.use(d.c); d.t += dt; const q = d.t / d.life; if (q >= 1 || (!s.free && d.y < 2) || d.off) { this.dab(d.x, d.y, d.w * 1.15, 3, 0, 1, 6, 0); return false; }
        const L = d.v * (1 - q * q) * dt * s.ppm * (.6 + .6 * Math.abs(Math.sin(d.t * 3 + d.wob))), n = Math.max(1, Math.ceil(L / (d.w * .5))); for (let i = 0; i < n; i++) { const wb = Math.sin((d.x * d.gx + d.y * d.gy) * .045 + d.wob) * .05; d.x += d.gx * L / n - d.gy * wb; d.y += d.gy * L / n + d.gx * wb; this.dab(d.x, d.y, d.w * (1 - q * .35), 1.1, 0, 1, 5, 0); } d.go += L; if (this.probe && s.n && d.go > .012 * s.ppm) { d.go = 0; const p = s.toWorld(d.x + d.gx * d.w, d.y + d.gy * d.w, .05), z = this.probe(p, s.n.clone().negate(), .11 + (s.depth || 0)); if (!z) d.off = true; } return true; });
      this.flush(); this.surf = keep; this.dripping = this.glass = false;
    } else if (this.closing) this.commit();
  }

  // ── Historial ───────────────────────────────────────────────────────────
  copy = (...a) => this.blit(...a);
  twin(m) { const u = m.uniforms; m.uniforms = {}; const c = m.clone(); m.uniforms = u; return c; }
  newRT(w, h) { const i = this.pool.findIndex(p => p.width === w && p.height === h); return i >= 0 ? this.pool.splice(i, 1)[0] : new THREE.WebGLRenderTarget(w, h, { count: 2, depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
  recycle(rt) { if (rt === this.zr) return; if (rt.width === rt.height && (rt.width === 512 || rt.width === this.world?.atlas?.tile) && this.pool.length < 90) this.pool.push(rt); else rt.dispose(); }
  // lo que se guarda para deshacer va en hojas grandes: pedir sitio no cuesta nada y cientos de trozos se copian de una pasada
  take(n) { const S = Math.max(n, this.budget < 2e8 ? 1024 : 2048), L = (this.pages ||= new Map()).get(n) || this.pages.set(n, []).get(n); let g = L.find(q => q.free.length); if (!g) { g = { rt: this.newRT(S, S), free: [], n }; for (let y = S - n; y >= 0; y -= n) for (let x = S - n; x >= 0; x -= n) g.free.push([x, y]); g.all = g.free.length; L.push(g); } const [x, y] = g.free.pop(); return { rt: g.rt, x, y, g }; }
  give(i) { i.g?.free.push([i.x, i.y]); }
  tidy() { for (const [n, L] of this.pages || []) { let one = false; this.pages.set(n, L.filter(g => { if (g.free.length < g.all) return true; if (!one) return one = true; g.rt.dispose(); return false; })); } }
  copyTo(src, dst, sx, sy, dx, dy, w, h) { const q = this.cq ||= new Map(); let m = q.get(dst); if (!m) q.set(dst, m = new Map()); let l = m.get(src); if (!l) m.set(src, l = []); l.push(dx, dy, w, h, sx - dx, sy - dy); }
  // ejecuta las copias pendientes. last: los lienzos que recalculan sus tamaños menores al terminar
  copyAll(last) {
    const N = 256, Q = this.cq; if (!Q?.size) return; if (!this.cM) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.cR = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); this.cO = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('r', this.cR); g.setAttribute('s', this.cO); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
      this.cM = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { t0: { value: null }, t1: { value: null }, z: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'precision highp float;in vec3 position;in vec4 r;in vec2 s;uniform vec2 z;flat out ivec2 o;void main(){o=ivec2(floor(s+.5));gl_Position=vec4((r.xy+position.xy*r.zw)*2./z-1.,0.,1.);}', fragmentShader: `precision highp float;uniform sampler2D t0,t1;flat in ivec2 o;${OUT}void main(){ivec2 p=ivec2(gl_FragCoord.xy)+o;oC=texelFetch(t0,p,0);oM=texelFetch(t1,p,0);}` })); this.cM.frustumCulled = false; this.cS = new THREE.Scene(); this.cS.add(this.cM); }
    const U = this.cM.material.uniforms; for (const [dst, m] of Q) { let left = [...m.values()].reduce((a, l) => a + Math.ceil(l.length / 6 / N), 0); for (const [src, l] of m) for (let i = 0; i < l.length; i += N * 6) { const n = Math.min(N, (l.length - i) / 6), a = this.cR.array, b = this.cO.array; for (let k = 0; k < n; k++) { const f = i + k * 6; for (let c = 0; c < 4; c++) a[k * 4 + c] = l[f + c]; b[k * 2] = l[f + 4]; b[k * 2 + 1] = l[f + 5]; } this.cR.needsUpdate = this.cO.needsUpdate = true; this.cM.geometry.instanceCount = n; U.t0.value = src.textures[0]; U.t1.value = src.textures[1]; U.z.value.set(dst.width, dst.height); if (last) this.mips(dst, last.has(dst) && !--left); this.draw(this.cS, dst); } } Q.clear();
  }
  // k: téxeles de origen por cada uno de destino (2 reduce, .5 amplía)
  blit(src, dst, sx, sy, dx, dy, w, h, k = 1) {
    if (src === dst) { const W = w * k, t = this.newRT(W, W); this.blit(src, t, sx, sy, 0, 0, W, W); t.textures.forEach(q => { q.minFilter = q.magFilter = THREE.NearestFilter; }); this.blit(t, dst, 0, 0, dx, dy, w, h, k); this.recycle(t); return; }
    if (k !== 1) { const m = this.zoom ||= Object.assign(this.twin(this.copyMesh.material), { uniforms: { t0: this.cU.t0, t1: this.cU.t1, o: this.cU.o, k: { value: 1 } }, fragmentShader: `precision highp float;uniform sampler2D t0,t1;uniform vec2 o;uniform float k;${OUT}vec4 g(sampler2D t,vec2 p){vec2 q=p-.5;ivec2 i=ivec2(floor(q)),m=textureSize(t,0)-1;vec2 f=q-vec2(i);return mix(mix(texelFetch(t,clamp(i,ivec2(0),m),0),texelFetch(t,clamp(i+ivec2(1,0),ivec2(0),m),0),f.x),mix(texelFetch(t,clamp(i+ivec2(0,1),ivec2(0),m),0),texelFetch(t,clamp(i+1,ivec2(0),m),0),f.x),f.y);}void main(){vec2 p=(gl_FragCoord.xy+o)*k;oC=g(t0,p);oM=g(t1,p);}` }); m.uniforms.k.value = k; const keep = this.copyMesh.material; this.copyMesh.material = m; this.blit(src, dst, sx, sy, dx, dy, w, h); this.copyMesh.material = keep; return; }
    const r = this.r, c = r.getRenderTarget(), ac = r.autoClear; this.cU.t0.value = src.textures[0]; this.cU.t1.value = src.textures[1]; this.cU.o.value.set(sx - dx, sy - dy);
    dst.viewport.set(dx, dy, w, h); dst.scissor.set(dx, dy, w, h); dst.scissorTest = true; r.autoClear = false; r.setRenderTarget(dst); r.render(this.copyScene, this.cam);
    dst.viewport.set(0, 0, dst.width, dst.height); dst.scissor.set(0, 0, dst.width, dst.height); dst.scissorTest = false; r.setRenderTarget(c); r.autoClear = ac;
  }
  commit() {
    if (this.on) { this.on = false; } if (this.flick) this.flick = null; const rec = this.rec; this.closing = false; if (!rec || !this.surf) return; this.use(this.paint); this.flush(); this.rec = null; if (!rec.size) return;
    const parts = [...rec.values()]; for (const p of parts) p.t.grow && p.t.key !== '@' && p.t.grow(p.x, p.y, p.x + p.w, p.y + p.h);
    this.hist.push({ gid: this.gid, parts, bytes: this.size(parts) }); let tot = this.hist.reduce((a, e) => a + e.bytes, 0); while (tot > this.budget && this.hist.length > 1) { const e = this.hist.shift(); tot -= e.bytes; this.free(e); this.lost = true; }
    // si aún chorrea, lo que caiga cuenta como un paso aparte
    if (this.drips.length) { this.rec = new Map(); this.closing = true; }
    this.onchange?.();
  }
  free(e) { e.parts.forEach(p => { this.give(p.img); if (p.tile) p.tile.ref--; }); }
  // deshacer y rehacer son lo mismo: se intercambia lo guardado con lo que hay en el muro
  swap(e) {
    e.parts = e.parts.filter(p => { if (!p.tile) return true; if (p.t.raise(p.tile, this.copy)) { p.tile.part = false; p.x = p.tile.x; p.y = p.tile.y; return true; } this.give(p.img); return false; });
    const now = e.parts.map(p => { if (p.z && p.img !== this.zero) return this.zero; const s = this.take(p.tile ? p.w : 512); this.copyTo(p.t.rt, s.rt, p.x, p.y, s.x, s.y, p.w, p.h); return s; }); this.copyAll(); for (const p of e.parts) this.copyTo(p.img.rt, p.t.rt, p.img.x, p.img.y, p.x, p.y, p.w, p.h); this.copyAll(new Set(e.parts.map(p => p.t.rt)));
    e.parts.forEach((p, i) => { this.give(p.img); p.img = now[i]; if (p.tile) p.t.dirty.add(p.tile.k); else { p.t.dirty = true; if (p.t.key !== '@') p.t.grow?.(...(e.box?.[0] === p.t ? e.box[1] : [p.x, p.y, p.x + p.w, p.y + p.h])); } }); e.bytes = this.size(e.parts); this.onchange?.();
  }
  undo() { this.drips = []; this.commit(); const g = this.hist.at(-1)?.gid; if (g == null) return false; while (this.hist.length && this.hist.at(-1).gid === g) { const e = this.hist.pop(); this.redoList.push(e); this.swap(e); } this.trim(); return true; }   // todo el gesto de una vez
  // lo deshecho también ocupa: si no cabe, se olvida lo que quedaría más lejos de rehacer
  trim() { const L = this.redoList; let tot = [...this.hist, ...L].reduce((a, e) => a + e.bytes, 0); while (tot > this.budget * 1.25 && L[0].gid !== L.at(-1).gid) { const g = L[0].gid; while (L[0].gid === g) { const e = L.shift(); tot -= e.bytes; this.free(e); } } this.tidy(); }
  redo() { const g = this.redoList.at(-1)?.gid; if (g == null) return false; while (this.redoList.length && this.redoList.at(-1).gid === g) { const e = this.redoList.pop(); this.hist.push(e); this.swap(e); } return true; }
  wipe(t, rects, same) { this.drips = []; this.commit(); if (!same) this.gid++; this.surf ||= t; this.rec = new Map(); const r = this.r, c = r.getRenderTarget(), rt = t.rt; for (const [x, y, w, h, q] of rects) q ? this.touchTile(t, q) : this.touch(t, x, y, x + w, y + h); this.copyAll(); for (const [x, y, w, h] of rects) { rt.scissor.set(x, y, w, h); rt.scissorTest = true; r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); } rt.scissorTest = false; rt.scissor.set(0, 0, rt.width, rt.height); r.setRenderTarget(c); this.mips(rt, true); this.blit(this.none1 ||= this.newRT(1, 1), rt, 0, 0, rt.width - 1, rt.height - 1, 1, 1); this.commit(); }
  clearSurface(s) {
    if (!s?.rt) return; const old = s.box && [...s.box]; this.wipe(s, [[0, 0, s.W, s.H]]); const e = this.hist.at(-1); if (e && old) e.box = [s, old]; s.dirty = true; s.box = null; const A = this.world?.atlas, q = {}; if (!A) return;
    const l = [...A.tiles.values(), ...A.cold.values()].filter(t => { if (t.a < 6) return false; const c = A.center(t), n = A.plane(t).n; s.toPx(c, q); return n.dot(s.n) > .8 && Math.abs(c.sub(s.o).dot(s.n)) < s.depth + .1 && q.x > -90 && q.y > -90 && q.x < s.W + 90 && q.y < s.H + 90; }).filter(t => A.raise(t, this.copy));
    if (l.length) { l.forEach(t => { t.part = false; }); this.wipe(A, l.map(t => [t.x, t.y, A.tile, A.tile, t]), true); l.forEach(t => A.dirty.add(t.k)); }
  }
  clearNear(A, p, R) { const l = [...A.tiles.values()].filter(t => A.center(t).distanceTo(p) < R && A.raise(t, this.copy)); l.forEach(t => { t.part = false; }); if (!l.length) return false; this.wipe(A, l.map(t => [t.x, t.y, A.tile, A.tile, t])); l.forEach(t => A.dirty.add(t.k)); return true; }
  // plantillas: se proyectan rectas sobre el muro y todo lo que sobresalga de él
  stamp(surf, tex, x, y, w, h, ang, op = 1) { this.sU.uO.value = op; this.commit(); this.gid++; const k = 600 / surf.ppm, L = new Lens(surf.toWorld(x, y).addScaledVector(surf.n, .4), surf.n.clone().negate(), .4, surf.u, 600, 0), R = Math.hypot(w, h) / 2 * k; this.surf = L; this.rec = new Map(); this.bb = [-R, -R, R, R]; this.nb = 0; this.sU.uTex.value = tex; this.sU.uR.value.set(0, 0, w / 2 * k, h / 2 * k); this.sU.uA.value = ang; this.splat(this.stScene, false); this.commit(); }
  blitOne(rt, one, x, y) { const q = this.copyMesh.material, m = this.eye ||= Object.assign(this.twin(q), { uniforms: { t0: { value: null }, o: { value: new THREE.Vector2() } }, fragmentShader: 'precision highp float;uniform sampler2D t0;uniform vec2 o;out vec4 c;void main(){c=texelFetch(t0,ivec2(gl_FragCoord.xy+o),0);}' }); m.uniforms.t0.value = rt.textures[0]; m.uniforms.o.value.set(Math.floor(x), Math.floor(y)); this.copyMesh.material = m; this.draw(this.copyScene, one); this.copyMesh.material = q; }
  reset() { this.drips = []; this.commit(); this.drips = []; this.rec = null; [...this.hist, ...this.redoList].forEach(e => this.free(e)); this.hist = []; this.redoList = []; this.tidy(); this.lost = false; this.wet.clear(); this.surf = null; }

  // ── Guardar y recuperar ─────────────────────────────────────────────────
  // varias baldosas de una sola lectura (hasta 16)
  pack(A, L) {
    const T = A.tile, S = T * 4; if (this.pk?.[0].width !== S) { this.pk?.forEach(p => p.dispose()); this.pk = [0, 1].map(() => new THREE.WebGLRenderTarget(S, S, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); } const keep = this.copyMesh.material, q = this.one ||= Object.assign(this.twin(keep), { uniforms: { t0: { value: null }, o: { value: new THREE.Vector2() } }, fragmentShader: 'precision highp float;uniform sampler2D t0;uniform vec2 o;out vec4 c;void main(){c=texelFetch(t0,ivec2(gl_FragCoord.xy+o),0);}' });
    this.copyMesh.material = q; this.pk.forEach((p, i) => { q.uniforms.t0.value = A.rt.textures[i]; L.forEach((t, n) => { const x = n % 4 * T, y = (n >> 2) * T; q.uniforms.o.value.set(t.x - x, t.y - y); p.viewport.set(x, y, T, T); p.scissor.set(x, y, T, T); p.scissorTest = true; this.draw(this.copyScene, p); }); p.viewport.set(0, 0, S, S); p.scissor.set(0, 0, S, S); p.scissorTest = false; }); this.copyMesh.material = keep; const H = Math.ceil(L.length / 4) * T; return { P: this.pk, S, H, B: [0, 1].map(() => new Uint8Array(S * H * 4)) };
  }
  split(A, L, { S, B }) { const T = A.tile; return L.map((t, n) => { let any = false; const data = B.map((b, z) => { const o = new Uint8Array(T * T * 4), x = n % 4 * T, y = (n >> 2) * T; for (let r = 0; r < T; r++) { const f = ((y + r) * S + x) * 4; o.set(b.subarray(f, f + T * 4), r * T * 4); } if (!z) for (let i = 3; i < o.length; i += 4) if (o[i]) { any = true; break; } return o; }); return any ? { a: t.a, c: t.c, w: T, h: T, data } : null; }); }
  async readTiles(A, L) { const T = A.tile, D = await read(this.r, A.rt, L.map(t => [t.x, t.y, T, T]), [0, 1]); return D.map((b, i) => ({ a: L[i].a, c: L[i].c, w: T, h: T, data: b })); }
  readNow(A, L) { const q = this.pack(A, L); q.P.forEach((p, i) => this.r.readRenderTargetPixels(p, 0, 0, q.S, q.H, q.B[i])); return this.split(A, L, q); }
  get low() { return this.lower ||= Object.assign(this.twin(this.copyMesh.material), { uniforms: this.cU, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneMinusDstAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneMinusDstAlphaFactor, blendDstAlpha: THREE.OneFactor }); }
  // vuelca datos en una baldosa · under: por debajo de lo que ya se pintó encima
  fillTile(A, t, d, under) {
    t.nw = false; const tx = d.data.map(b => { const q = new THREE.DataTexture(b, d.w, d.h); q.needsUpdate = true; return q; }), keep = this.copyMesh.material; if (under) this.copyMesh.material = this.low;
    this.blit({ textures: tx }, A.rt, 0, 0, t.x, t.y, d.w, d.h); this.copyMesh.material = keep; tx.forEach(q => q.dispose());
  }
  writeTile(A, d, light) { if (d.w !== A.tile) return this.scaleTile(A, d, light); A.epoch++; A.quiet = true; const t = A.get(d.a, d.c, this.copy, light); A.quiet = false; if (!t) return; t.part = false; this.fillTile(A, t, d); }
  scaleTile(A, d, light) { const n = A.tile, k = d.w / n; d = { ...d, w: n, h: n, data: d.data.map(b => { const o = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const f = ((y * k | 0) * d.w + (x * k | 0)) * 4; o.set(b.subarray(f, f + 4), (y * n + x) * 4); } return o; }) }; this.writeTile(A, d, light); }
  // qué parte del muro hay que guardar, y sus píxeles por franjas: primero todo el color, después todo el acabado
  area(s) { if (!s.box || !s.rt) return null; const x = Math.max(0, s.box[0]), y = Math.max(0, s.box[1]), w = Math.min(s.W, s.box[2]) - x, h = Math.min(s.H, s.box[3]) - y; return w < 1 || h < 1 ? null : { x, y, w, h, W: s.W, H: s.H }; }
  strip(s, d, i, y, h) { return read(this.r, s.rt, [[d.x, d.y + y, d.w, h]], [i]).then(q => q[0][0]); }
  write(s, d) {
    s.alloc(this.r); const k = s.W / d.W, same = d.W === s.W && d.H === s.H, tx = d.data.map(b => { const t = new THREE.DataTexture(b, d.w, d.h); if (!same) t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; });
    // guardado con otra resolución (p. ej. el modo ligero del móvil): se reescala
    const keep = this.copyMesh.material; if (!same) { d = { x: Math.floor(d.x * k), y: Math.floor(d.y * k), w: Math.max(1, Math.floor(d.w * k)), h: Math.max(1, Math.floor(d.h * k)) }; const m = this.copyMesh.material = this.twin(keep); m.uniforms = { ...this.cU, z: { value: new THREE.Vector2(1 / d.w, 1 / d.h) } }; m.fragmentShader = `precision highp float;uniform sampler2D t0,t1;uniform vec2 o,z;${OUT}void main(){vec2 p=(gl_FragCoord.xy+o)*z;oC=texture(t0,p);oM=texture(t1,p);}`; }
    this.blit({ textures: tx }, s.rt, 0, 0, d.x, d.y, d.w, d.h); if (!same) { this.copyMesh.material.dispose(); this.copyMesh.material = keep; } tx.forEach(t => t.dispose()); s.grow(d.x, d.y, d.x + d.w, d.y + d.h); s.uniforms.uPOn.value = 1; return true;
  }
}
function smooth(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function gauss() { return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random()); }
