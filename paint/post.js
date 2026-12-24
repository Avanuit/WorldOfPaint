// Posproceso propio: MSAA + HDR, oclusión ambiental a media resolución, profundidad de campo,
// desenfoque de movimiento, resplandor y revelado final (AgX). Todo se puede apagar por separado.
import * as THREE from 'three';

const VS = 'in vec3 position;out vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position,1.);}';
const HD = 'precision highp float;precision highp sampler2D;in vec2 v;out vec4 o;';
const DEP = 'uniform sampler2D tD;uniform vec2 uNF;uniform mat4 uPI;float lin(float d){return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x));}vec3 vp(vec2 u,float d){vec4 p=uPI*vec4(vec3(u,d)*2.-1.,1.);return p.xyz/p.w;}';
const N = 'float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}';

export class Post {
  constructor(r) {
    this.r = r; this.on = { ao: true, dof: true, bloom: true, motion: false, grain: true, msaa: 4 }; this.scale = 1; this.focus = 2; this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const S = (f, u) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: HD + f, uniforms: Object.fromEntries(Object.entries(u).map(([k, x]) => [k, { value: x }])), depthTest: false, depthWrite: false });
    const V2 = () => new THREE.Vector2(), M4 = () => new THREE.Matrix4();
    this.m = {
      ao: S(`${DEP}${N}uniform vec2 uR;uniform float uRad,uK;uniform mat4 uP;
        void main(){float d=texture(tD,v).r;if(d>=1.){o=vec4(1.,1.,0.,1.);return;}vec2 e=1./uR;vec3 p=vp(v,d);
          vec3 r1=vp(v+vec2(e.x,0.),texture(tD,v+vec2(e.x,0.)).r)-p,r2=p-vp(v-vec2(e.x,0.),texture(tD,v-vec2(e.x,0.)).r),u1=vp(v+vec2(0.,e.y),texture(tD,v+vec2(0.,e.y)).r)-p,u2=p-vp(v-vec2(0.,e.y),texture(tD,v-vec2(0.,e.y)).r);
          vec3 n=normalize(cross(abs(r1.z)<abs(r2.z)?r1:r2,abs(u1.z)<abs(u2.z)?u1:u2));float a=ign(gl_FragCoord.xy)*6.283,s=0.;float rad=uRad*uP[1][1]*.5/-p.z;
          for(int i=0;i<12;i++){float f=(float(i)+.5)/12.;float t=a+float(i)*2.39996;vec2 q=v+vec2(cos(t),sin(t))*f*rad*vec2(uR.y/uR.x,1.);vec3 w=vp(q,texture(tD,q).r)-p;float l=dot(w,w);s+=max(0.,dot(n,w)/sqrt(l+1e-5)-.12)*smoothstep(uRad*uRad*2.,0.,l);}
          o=vec4(clamp(1.-s/12.*uK,0.,1.),-p.z/200.,0.,1.);}`, { tD: null, uNF: V2(), uPI: M4(), uP: M4(), uR: V2(), uRad: .45, uK: 2.6 }),
      aob: S('uniform sampler2D tA;uniform vec2 uE;void main(){vec2 c=texture(tA,v).rg;float s=c.r,w=1.;for(int i=-3;i<=3;i++){if(i==0)continue;vec2 q=texture(tA,v+uE*float(i)).rg;float k=exp(-abs(q.g-c.g)*200./max(.02,c.g*12.))*(1.-abs(float(i))*.2);s+=q.r*k;w+=k;}o=vec4(s/w,c.g,0.,1.);}', { tA: null, uE: V2() }),
      down: S('uniform sampler2D t;uniform vec2 e;uniform float uT;void main(){vec3 c=vec3(0.);float w=0.;for(int i=0;i<4;i++){vec2 k=vec2(i%2==0?-1.:1.,i<2?-1.:1.);vec3 s=min(texture(t,v+k*e).rgb,vec3(30.));float l=1./(1.+max(s.r,max(s.g,s.b)));c+=s*l;w+=l;}c/=w;float b=max(c.r,max(c.g,c.b));c*=uT>0.?smoothstep(uT,uT*2.2,b):1.;o=vec4(c,1.);}', { t: null, e: V2(), uT: 0 }),
      up: S('uniform sampler2D t,b;uniform vec2 e;uniform float k;void main(){vec3 c=texture(t,v).rgb*4.;c+=texture(t,v+e*vec2(1,0)).rgb*2.+texture(t,v-e*vec2(1,0)).rgb*2.+texture(t,v+e*vec2(0,1)).rgb*2.+texture(t,v-e*vec2(0,1)).rgb*2.;c+=texture(t,v+e).rgb+texture(t,v-e).rgb+texture(t,v+e*vec2(1,-1)).rgb+texture(t,v+e*vec2(-1,1)).rgb;o=vec4(texture(b,v).rgb+c/16.*k,1.);}', { t: null, b: null, e: V2(), k: .85 }),
      dof: S(`${DEP}${N}uniform sampler2D t;uniform vec2 uR;uniform float uF,uA,uBr;/* solo se ablanda el fondo: lo que queda delante de donde se mira sigue nítido */float coc(float z){return clamp(uA*max(z-uF*1.15,0.)/z,0.,1.);}
        void main(){float z=lin(texture(tD,v).r),c=coc(z);vec3 s=min(texture(t,v).rgb,vec3(14.));float w=1.,a=ign(gl_FragCoord.xy)*6.283;for(int i=0;i<22;i++){float f=sqrt((float(i)+.5)/22.);float h=a+float(i)*2.39996;vec2 q=v+vec2(cos(h),sin(h))*f*uBr/uR;float zz=lin(texture(tD,q).r),cc=coc(zz);float k=zz>z?min(cc,c+.02):cc;k=smoothstep(f-.25,f+.1,k);s+=min(texture(t,q).rgb,vec3(14.))*k;w+=k;}o=vec4(s/w,c);}`, { t: null, tD: null, uNF: V2(), uPI: M4(), uR: V2(), uF: 2, uA: .5, uBr: 9 }),
      fin: S(`${DEP}${N}uniform sampler2D t,tA,tB,tF;uniform vec4 uOn;uniform vec2 uR;uniform float uTime,uExp,uVig,uGr,uMo,uSat,uCon,uBK,uFe,uFl,uP1;uniform vec2 uCr;uniform mat4 uPV,uVI;uniform vec3 uTint;
        vec3 agx(vec3 c){const mat3 i=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);const mat3 u=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
          c=i*c;c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.);vec3 x2=c*c,x4=x2*x2;c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;float l=dot(c,vec3(.2126,.7152,.0722));c=pow(max(c,0.),vec3(uCon));c=l*0.+mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,uSat);return clamp(u*c,0.,1.);}
        void main(){vec2 V=v,pc=(v-.5)*uR;float ring=1.;pc/=min(uR.x*uCr.x,uR.y*uCr.y);if(uFe>0.){float r=length(pc)/1.16;ring=1.-smoothstep(.975,.995,r);vec2 k=(v-.5)*uR;k/=max(length(k),1e-4);V=.5+k*tan(min(r,1.)*uFe)*uP1*uR.y*.5/uR;}vec3 c=texture(t,V).rgb;float d=texture(tD,V).r;
          if(uOn.x>.5){float z=lin(d)/200.;vec2 e=2./uR;float s=0.,w=0.;for(int i=0;i<4;i++){vec2 q=texture(tA,V+(vec2(i%2,i/2)-.5)*e).rg;float k=1./(abs(q.g-z)*300.+.02);s+=q.r*k;w+=k;}c*=mix(1.,s/w,.8);}
          if(uMo>.0&&d<1.&&lin(d)>.8){vec4 p=uVI*vec4(vec3(V,d)*2.-1.,1.);p/=p.w;vec4 q=uPV*p;vec2 m=(V-(q.xy/q.w*.5+.5))*uMo;float l=length(m);if(l>.0008){m*=min(1.,.035/l);float j=ign(gl_FragCoord.xy)-.5;for(int i=1;i<8;i++)c+=texture(t,V-m*((float(i)+j)/8.-.5)).rgb;c/=8.;}}
          if(uOn.y>.5){vec2 e=1.6/uR;vec4 f=texture(tF,V)*.28+.18*(texture(tF,V+e*vec2(1,.38))+texture(tF,V+e*vec2(-.38,1))+texture(tF,V-e*vec2(1,.38))+texture(tF,V-e*vec2(-.38,1)));c=mix(c,f.rgb,smoothstep(.06,.32,f.a));}
          if(uOn.z>.5)c+=texture(tB,V).rgb*uBK;
          if(uFl>0.){float z=lin(d);c*=.62+uFl*exp(-dot(pc,pc)*.55)/(z*z+.5);}vec2 q=V-.5;q.x*=mix(1.,uR.x/uR.y,.35);c*=mix(1.,smoothstep(.95,.25,length(q)),uVig);c=agx(c*uExp*uTint);
          float g=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*91.7,vec2(12.9898,78.233)))*43758.5453)-.5;c+=g*(uGr*(1.-c)+1./255.);o=vec4(c*ring,1.);}`,
        { t: null, tD: null, tA: null, tB: null, tF: null, uNF: V2(), uPI: M4(), uOn: new THREE.Vector4(), uR: V2(), uTime: 0, uExp: 1, uVig: .5, uGr: .035, uMo: 0, uSat: 1.3, uCon: 1.12, uBK: .06, uFe: 0, uFl: 0, uP1: 1, uCr: new THREE.Vector2(.5, .5), uPV: M4(), uVI: M4(), uTint: new THREE.Vector3(1, 1, 1) }),
    };
    this.pv = new THREE.Matrix4(); this.first = true;
  }
  size(w, h, pr) { this.cw = w; this.ch = h; this.pr = pr; this.alloc(); }
  alloc() {
    const W = Math.max(2, Math.round(this.cw * this.pr * this.scale)), H = Math.max(2, Math.round(this.ch * this.pr * this.scale)); if (this.W === W && this.H === H && this.ms === this.on.msaa) return;
    this.free(); this.W = W; this.H = H; this.ms = this.on.msaa; const T = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.main = T(W, H, { depthBuffer: true, samples: this.on.msaa, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
    this.a1 = T(W / 2, H / 2); this.a2 = T(W / 2, H / 2); this.d1 = T(W / 2, H / 2); this.bl = []; let w = W / 2, h = H / 2; for (let i = 0; i < 6 && w > 8 && h > 8; i++) { this.bl.push([T(w, h), T(w, h)]); w /= 2; h /= 2; }
  }
  free() { this.main?.depthTexture.dispose();[this.main, this.a1, this.a2, this.d1, ...(this.bl || []).flat()].forEach(x => x?.dispose()); }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, cam, time) {
    const r = this.r, { ao, aob, down, up, dof, fin } = this.m, on = this.on; this.alloc(); r.autoClear = true; r.setRenderTarget(this.main); r.render(scene, cam); r.info.autoReset = false; r.autoClear = false;
    const D = this.main.depthTexture, W = this.W, H = this.H, dep = m => { const u = m.uniforms; u.tD.value = D; u.uNF.value.set(cam.near, cam.far); u.uPI.value.copy(cam.projectionMatrixInverse); u.uR.value.set(W, H); };
    if (on.ao) { dep(ao); ao.uniforms.uR.value.set(W / 2, H / 2); ao.uniforms.uP.value.copy(cam.projectionMatrix); this.pass(ao, this.a1); aob.uniforms.tA.value = this.a1.texture; aob.uniforms.uE.value.set(2 / W, 0); this.pass(aob, this.a2); aob.uniforms.tA.value = this.a2.texture; aob.uniforms.uE.value.set(0, 2 / H); this.pass(aob, this.a1); }
    if (on.dof) { dep(dof); dof.uniforms.uR.value.set(W / 2, H / 2); dof.uniforms.t.value = this.main.texture; dof.uniforms.uF.value = this.focus; this.pass(dof, this.d1); }
    if (on.bloom) { const b = this.bl; let src = this.main; down.uniforms.uT.value = 0; b.forEach(([x], i) => { down.uniforms.t.value = src.texture; down.uniforms.e.value.set(.5 / x.width, .5 / x.height); this.pass(down, x); src = x; }); let s = b[b.length - 1][0]; for (let i = b.length - 2; i >= 0; i--) { up.uniforms.t.value = s.texture; up.uniforms.b.value = b[i][0].texture; up.uniforms.e.value.set(1 / s.width, 1 / s.height); this.pass(up, b[i][1]); s = b[i][1]; } fin.uniforms.tB.value = s.texture; }
    dep(fin); const u = fin.uniforms, vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (this.first) { this.pv.copy(vp); this.first = false; }
    u.t.value = this.main.texture; u.tA.value = this.a1.texture; u.tF.value = this.d1.texture; u.uOn.value.set(+on.ao, +on.dof, +on.bloom, 0); u.uP1.value = cam.projectionMatrix.elements[5]; u.uMo.value = on.motion ? .5 : 0; u.uGr.value = on.grain ? this.grain ?? .035 : 0; u.uTime.value = time; u.uPV.value.copy(this.pv); u.uVI.value.copy(vp).invert(); this.pv.copy(vp);
    this.pass(fin, this.out || null); r.setRenderTarget(null); r.info.autoReset = true;
  }
}
