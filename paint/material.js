// Materiales PBR con luz horneada (Cycles), reflejos con corrección de caja y la capa de pintura encima.
import * as THREE from 'three';
import { KSD } from './cardsdf.js';

const C = THREE.ShaderChunk;
const LIGHTS = C.lights_fragment_maps
  .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', `
    #ifdef FIELD
      // el horneado vale cero sobre lo que era negro (gomas, ranuras): pintado, recibe la luz que llega a esa zona.
      // Las sombras de verdad, que nunca bajan tanto, se respetan.
      if(wpCov>.01&&wpS>.5){ vec3 fl=texture2D(uField,wpUV.xy).rgb;float r=dot(irradiance,vec3(.333))/max(dot(fl,vec3(.333)),1e-4);irradiance=mix(irradiance,max(irradiance,fl*.85),wpCov*(1.-smoothstep(.05,.14,r))); }
    #endif
    #if defined(PAINTED) && defined(BAKED) && defined(LIFT)
      if(wpLf>0.){ float r=dot(irradiance,vec3(.333))/wpLf;irradiance=mix(irradiance,max(irradiance,vec3(wpLf*.85)),wpCov*(1.-smoothstep(.05,.14,r))); }
    #endif
    #ifdef GLASS
      totalEmissiveRadiance+=wpThru*.318;
    #endif
    #ifdef BAKED
      // la luz difusa ya viene horneada; el relieve se recupera con la dirección dominante
      { vec3 nW=inverseTransformDirection(geometryNormal,viewMatrix);float k=dot(nW,uBL)-dot(normalize(vWN)*faceDirection,uBL);irradiance*=clamp(1.+k*.9,.35,1.9); }
      irradiance*=wpShade;
    #else
      iblIrradiance += getIBLIrradiance( geometryNormal ) * uAmb;
    #endif`)
  .replace('radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', `
    { float occ=1.;
      #ifdef BAKED
        float lum=dot(irradiance,vec3(.2126,.7152,.0722))/PI;occ=clamp(lum/uOcc,.06,1.);occ=mix(occ,sqrt(occ),wpMetal);
      #endif
      radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * occ * uSpec * (1.-.72*wpDull); }`);
const ENV = C.envmap_physical_pars_fragment.replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );', `reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
      #ifdef BOXED
        { vec3 rv=reflectVec+vec3(equal(reflectVec,vec3(0.)))*1e-4;rv=mix(rv,sign(rv)*1e-4,vec3(lessThan(abs(rv),vec3(1e-4))));vec3 a=(uBMax+.05-vWPos)/rv,b=(uBMin-.05-vWPos)/rv,m=max(a,b);float t=min(min(m.x,m.y),m.z);vec3 ou=max(max(uBMin-vWPos,vWPos-uBMax),vec3(0.));reflectVec=normalize(mix(normalize(vWPos+reflectVec*max(t,0.)-uBPos),reflectVec,smoothstep(.02,.3,max(ou.x,max(ou.y,ou.z))))); }
      #endif`);

const PARS = `
varying vec3 vWPos;varying vec3 vWN;
#ifdef VBAKE
varying vec3 vBake;uniform float uVM;
#endif
uniform vec3 uBL,uBMin,uBMax,uBPos;uniform float uOcc,uSpec,uAmb,uFill;
float wpMetal=0.;float wpShade=1.;float wpCov=0.;float wpNeon=0.;float wpDull=0.;float wpGlass=0.;vec3 wpCol=vec3(0.);
float wh(vec2 p){vec3 k=fract(vec3(p.xyx)*.1031);k+=dot(k,k.yzx+33.33);return fract((k.x+k.y)*k.z);}
float wn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+vec2(1,1)),f.x),f.y);}
float wf(vec2 p){return wn(p)*.5+wn(p*2.03+7.)*.27+wn(p*4.1+3.)*.15+wn(p*8.3)*.08;}
#ifdef MACRO
uniform float uMacro;
#endif
#ifdef CARD
uniform vec4 kS,kP,kB,kD;uniform vec2 kX;uniform float kF,kId;uniform sampler2D kInk;varying vec2 vK;varying float vKn;${KSD}
#endif
#ifdef PAINTED
#ifdef SURFACE
uniform sampler2D uPaint,uPaintM;uniform mat4 uPM;uniform vec3 uPN;uniform float uPOn,uPD;uniform vec2 uPPx,uPS;
#endif
vec3 wpUV=vec3(-1.);vec2 wpMM=vec2(0.);float wpS=0.,wpLf=0.;
uniform vec4 uAim,uCan;uniform vec3 uAimV,uAimN;uniform vec2 uAimK;uniform vec4 uAimS,uAimC,uAimH;
uniform sampler2D uAt,uAtM;uniform highp usampler2D uAtT;uniform vec2 uAtS;uniform float uAtOn;
uvec2 atGet(uint k){uint h=(k*2654435761u)>>AT_SH;for(int i=0;i<12;i++){uvec2 e=texelFetch(uAtT,ivec2(int(h%uint(AT_TW)),int(h/uint(AT_TW))),0).rg;if(e.x==k||e.x==0u)return e;h=(h+1u)&AT_MASK;}return uvec2(0u);}
int atAx(vec3 n){vec3 a=abs(n);return a.x>=a.y&&a.x>=a.z?(n.x<0.?1:0):a.y>=a.z?(n.y<0.?3:2):(n.z<0.?5:4);}
// pintura de la cara ax en el punto q: la capa propia y la vecina más cercana; cada téxel recuerda su profundidad exacta y gana la que coincide con esta superficie
void atPick(vec3 q,int ax,uint sd,vec3 dX,vec3 dY,inout vec4 p,inout vec4 f,inout float lf){
  vec2 g=ax<2?q.zy:ax<4?q.xz:q.xy,w=floor(g*AT_K),m=g*AT_K-w,gx=(ax<2?dX.zy:ax<4?dX.xz:dX.xy)*AT_K*AT_IN,gy=(ax<2?dY.zy:ax<4?dY.xz:dY.xy)*AT_K*AT_IN;float z=(ax<2?q.x:ax<4?q.y:q.z)*AT_DZ,fz=fract(z);int iz=int(floor(z));gx*=min(1.,AT_GUT*1.25/max(length(gx),1e-4));gy*=min(1.,AT_GUT*1.25/max(length(gy),1e-4));
  for(int k=0;k<2;k++){ int o=k==0?0:(fz>.5?1:-1);uvec2 t=atGet(((uint(ax+1)<<29)|((uint(int(w.x)+256)&511u)<<20)|((uint(int(w.y)+256)&511u)<<11)|(uint(iz+o+1024)&2047u))^sd);if(t.x==0u)continue;
    float h=(t.y&16384u)!=0u?.5:1.;vec2 uv=(vec2(float(t.y&127u),float((t.y>>7)&127u))*64.+(AT_GUT+m*AT_IN)*h)*uAtS,ux=gx*h*uAtS,uy=gy*h*uAtS;vec4 p2=textureGrad(uAt,uv,ux,uy);if(p2.a<=.002)continue;
    vec4 f2=textureGrad(uAtM,uv,ux,uy);float ia=1./max(f2.a,.004),mr=f2.r*ia*2.-1.,zd=abs(f2.b*ia*3.-1.+float(o)-fz)/AT_DZ,zw=1.-smoothstep(.05,.075,zd),lu=float((t.y>>16)&255u)/255.;lf=max(lf,lu*lu*16.);
    p2*=zw;if(p2.a>p.a){p=p2;f=vec4(max(0.,mr-.01)*f2.a,f2.g,max(0.,-mr-.01)*f2.a,f2.a)*zw;} } }
#ifdef GLASS
vec3 wpThru=vec3(0.);
#endif
#ifdef WMOVE
varying vec3 vWRest;
#define PPOS vWRest
#else
#define PPOS vWPos
#endif
#ifdef FIELD
uniform sampler2D uField;
#endif
#endif`;
const SURF = `
#ifdef CARD
{ if(kF<1.&&wh(floor(gl_FragCoord.xy))>kF)discard;float kd=kSd(vK,kS,kP),kf=dot(vK,kD.xy)-kD.z,tp=kTape(vK,kS,kB.x<.5?smoothstep(.02,.13,kB.y-kf):1.),fw=max((fwidth(vK.x)+fwidth(vK.y))*.5,1e-5),cv=clamp(.5-kd/fw,0.,1.),ct=clamp(.5-tp/fw,0.,1.),al=max(cv,ct);if(al<.05)discard;diffuseColor.a=al;
  float lod=smoothstep(.0022,.0007,fw),fl=sin(vK.x*837.),fib=wf(vK*vec2(46.,230.)+kId*7.),bl=wf(vK*3.3+kId*3.),ed=smoothstep(-.0032-fw,-.0006,kd)*cv;
  vec3 c=mix(vec3(.36,.215,.098),vec3(.50,.315,.155),clamp(fib*.55+bl*.6,0.,1.));c*=1.+fl*(gl_FrontFacing?.022:.17)*lod;c*=1.-.35*smoothstep(.70,.78,wn(vK*340.+kId))*lod;c*=1.-.10*smoothstep(.012,.0,abs(fract((vK.x+kS.x)/.62+.37)-.5)*.62);
  if(gl_FrontFacing&&kS.x>.27&&kS.y>.2){ vec2 q=(vK-vec2(-kS.x+.03,-kS.y+.02))/vec2(.24,.12);if(all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.))))c=mix(c,vec3(.035,.03,.035),texture2D(kInk,q).r*.72*(.7+.4*fib)); }
  c=mix(c,vec3(.60,.43,.25)*(.8+.3*step(0.,sin((vK.x-vK.y)*1500.))*lod),ed*.85);float tx=wn(vK*vec2(520.,90.))*.5+wn(vK*vec2(90.,700.))*.5;c*=.42+.58*smoothstep(-.1,1.,abs(vKn));diffuseColor.rgb=mix(c,vec3(.66,.575,.36)*(.86+.2*tx)*(gl_FrontFacing?1.:.8),ct);roughnessFactor=mix(.94,.62,ct); }
#endif
#ifdef MACRO
{ vec3 a=abs(vWN);vec2 q=a.y>max(a.x,a.z)?vWPos.xz:(a.x>a.z?vWPos.zy:vWPos.xy);float m=wf(q*.55),m2=wf(q*vec2(2.3,.35)+31.);diffuseColor.rgb*=1.+uMacro*((m-.5)*.75+(m2-.5)*.35);roughnessFactor=clamp(roughnessFactor+(m-.5)*.35*uMacro,.04,1.); }
#endif
#ifdef PAINTED
{ vec3 dX=dFdx(PPOS),dY=dFdy(PPOS),gN=normalize(cross(dX,dY));vec4 p=vec4(0.),f=vec4(0.);float e=0.;
  #ifdef CARD
  wpS=1.;wpUV=vec3((vK+kX)/(2.*kX),0.);wpMM=vK;if(gl_FrontFacing&&uPOn>.5){ p=texture2D(uPaint,wpUV.xy);if(p.a>.002){f=texture2D(uPaintM,wpUV.xy);e=texture2D(uPaint,wpUV.xy+vec2(0.,uPPx.y*1.5)).a-texture2D(uPaint,wpUV.xy-vec2(0.,uPPx.y*1.5)).a;} }
  #elif defined(SURFACE)
  wpUV=(uPM*vec4(PPOS,1.)).xyz;
  if(wpUV.x>0.&&wpUV.x<1.&&wpUV.y>0.&&wpUV.y<1.&&abs(wpUV.z)<uPD&&dot(gN,uPN)>.5){
    wpMM=wpUV.xy*uPS;wpS=1.;
    if(uPOn>.5){ p=texture2D(uPaint,wpUV.xy);if(p.a>.002){f=texture2D(uPaintM,wpUV.xy);e=texture2D(uPaint,wpUV.xy+vec2(0.,uPPx.y*1.5)).a-texture2D(uPaint,wpUV.xy-vec2(0.,uPPx.y*1.5)).a;} } }
  #endif
  // el resto del mundo: baldosa de la cara y la celda en que cae el punto
  int ax=atAx(gN);if(wpS<.5){ vec3 q=PPOS+AT_OFF;wpMM=ax<2?q.zy:ax<4?q.xz:q.xy;if(uAtOn>.5)atPick(q,ax,0u,dX,dY,p,f,wpLf); }
  #ifdef GLASS
  // cristal: a través de él se ve la pintura de la otra cara, del revés y con el brillo del vidrio delante. Lo que asoma es la primera mano
  float gb=0.,gm=0.;vec3 gc=vec3(0.);
  { vec4 u=vec4(0.),v=vec4(0.);float gl=0.;vec3 Q=PPOS-gN*.006,q=Q+AT_OFF;
    if(uAtOn>.5){ atPick(q,ax^1,1024u,dX,dY,u,v,gl);if(u.a<.94){ vec4 u2=vec4(0.),v2=vec4(0.);atPick(q,ax^1,0u,dX,dY,u2,v2,gl);if(u2.a>u.a+.06){u=u2;v=v2;} } }
    #ifdef SURFACE
    if(uPOn>.5&&dot(gN,uPN)<-.5){ vec3 s=(uPM*vec4(Q,1.)).xyz;if(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.&&abs(s.z)<uPD){ vec4 u2=textureGrad(uPaint,s.xy,(uPM*vec4(dX,0.)).xy,(uPM*vec4(dY,0.)).xy);if(u2.a>u.a+.06){u=u2;v=texture2D(uPaintM,s.xy);gl=max(gl,.6);} } }
    #endif
    if(u.a>.002){ gc=pow(u.rgb/u.a,vec3(2.2));gb=1.-pow(1.-min(u.a,1.),1.+u.a);gm=v.r/max(v.a,.004);diffuseColor.rgb=mix(diffuseColor.rgb,gc,gb);metalnessFactor=mix(metalnessFactor,gm,gb);roughnessFactor=mix(roughnessFactor,min(roughnessFactor,mix(.09,.2,gm)),gb);
      wpThru=gc*gb*gl*mix(.42,.05,gb*gb)*(1.-gm); } }
  #endif
  float a=p.a;
  if(a>.002){ vec3 c=p.rgb/a,g=f.rgb/max(f.a,.004);
    { // la trama de gotas se define por debajo del téxel cuando estás cerca
      float fp=length(fwidth(vWPos)),n=.62*wh(floor(wpMM*1150.))+.38*wh(floor(wpMM*560.)+9.);a=mix(a,smoothstep(n-.2,n+.2,a),4.*a*(1.-a)*.22*(1.-smoothstep(.0012,.003,fp)));a=1.-pow(1.-min(a,1.),1.+1.1*a*a*a); }
    wpDull=a*(1.-g.r)*smoothstep(.1,.6,g.g);wpCol=pow(c,vec3(2.2));wpCov=a;wpMetal=g.r*a;wpNeon=g.b*a;
    diffuseColor.rgb=mix(diffuseColor.rgb,wpCol,a);roughnessFactor=mix(roughnessFactor,g.g,a);metalnessFactor=mix(metalnessFactor,g.r,a);diffuseColor.rgb*=1.-e*.10*a; }
  #ifdef GLASS
  wpThru*=1.-wpCov;wpCol=mix(gc,wpCol,wpCov/max(wpCov+gb*(1.-wpCov),.001));wpMetal+=gm*gb*(1.-wpCov);wpGlass=gb*(1.-wpCov);
  #endif
  #ifdef DECAL
  diffuseColor.a*=1.-smoothstep(.0,.75,wpCov);
  #ifdef WEAR
  // desgaste: la pintura vieja salta con el roce y el sol
  { vec3 w=abs(vWN);vec2 q=w.y>max(w.x,w.z)?vWPos.xz:(w.x>w.z?vWPos.zy:vWPos.xy);diffuseColor.a*=1.-WEAR*(smoothstep(.60,.70,wf(q*2.6)+.10*wn(q*46.))*.9+.12*wn(q*90.));if(diffuseColor.a<.02)discard; }
  #endif
  #else
  if(diffuseColor.a<1.)diffuseColor.a=mix(diffuseColor.a,1.,wpCov+wpGlass);
  // sombra de la lata y guía del trazo, en el mundo
  if(uAimK.x+uAimK.y>.001){ vec3 s=vWPos-uCan.xyz;float dv=dot(s,uAimV);s-=uAimV*dv*.5;wpShade=1.-uAimK.y*exp(-dot(s,s)/(uCan.w*uCan.w))*step(.1,dot(gN,uAimN));
    // la mira enseña lo que va a salir: forma, ancho, borde y carga; el círculo de puntos es el flare de la cap
    // (vista desde el ojo, igual que la proyección del trazo: no se corta al cambiar de plano)
    vec3 ad=uAim.xyz-cameraPosition,ap=vWPos-cameraPosition;float aD=length(ad);ad/=aD;float az=dot(ap,ad);ap=ap*(aD/max(az,.02))-ad*aD;vec3 av=normalize(uAimV-ad*dot(uAimV,ad)),au=cross(ad,av);vec2 aq=vec2(dot(ap,au),dot(ap,av));aq=vec2(uAimS.y*aq.x+uAimS.z*aq.y,(uAimS.y*aq.y-uAimS.z*aq.x)/uAimS.x);
    float ar=length(aq),fw=fwidth(ar)*1.3,al=ar/uAim.w,aw=uAimK.x*step(.02,az)*(1.-smoothstep(aD*1.3+.45,aD*1.7+1.1,az)),at=atan(aq.y,aq.x)*.15915;
    float af=exp(-.69*pow(al,uAimH.x))*mix(1.,1.12*exp(-pow((al-.76)/.27,2.))+uAimH.z*exp(-pow(al/.25,2.))+.17,uAimH.y);diffuseColor.rgb=mix(diffuseColor.rgb,uAimC.rgb,clamp(af,0.,1.)*uAimC.a*aw);
    float ring=smoothstep(fw,0.,abs(ar-uAim.w)-fw*.35)*(uAimH.w>.5?step(.45,fract(at*12.)):1.),dots=uAimS.w>0.?smoothstep(fw,0.,abs(ar-uAimS.w)-fw*.35)*step(.6,fract(at*36.))*.75:0.;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.)-step(.5,dot(diffuseColor.rgb,vec3(.33))),max(ring,dots)*aw); }
  #endif
}
#endif`;

// el cartón se enrolla en espiral (al pegarlo) o se dobla hacia atrás (al despegarlo)
// kB: modo, frente, radio, grosor o ángulo · kD: dirección, inicio, largo
const BEND = `uniform vec4 kB,kD;varying vec2 vK;varying float vKn;void kBend(vec2 r,out vec3 P,inout vec3 N){vK=r;vec2 D=kD.xy;float q=dot(r,D)-kD.z-kB.y;P=vec3(r,0.);N=vec3(0.,0.,1.);vKn=1.;if(q<=0.)return;
  if(kB.x<.5){float k=kB.w/3.14159,r0=sqrt(kB.z*kB.z+(kD.w-kB.y)*k),rr=sqrt(max(kB.z*kB.z*.5,r0*r0-q*k)),t=2.*(r0-rr)/k;P=vec3(r+D*(rr*sin(t)-q),r0-rr*cos(t));N=vec3(-D*sin(t),cos(t));}
  else{float R=kB.z,t=min(q/R,kB.w),e=q-R*t;P=vec3(r+D*(R*sin(t)+e*cos(t)-q),R*(1.-cos(t))+e*sin(t));N=vec3(-D*sin(t),cos(t));}vKn=N.z;}`;

export function makeEnv() { return { uBL: { value: new THREE.Vector3(0, 1, 0) }, uOcc: { value: .35 }, uSpec: { value: 1 }, uAmb: { value: 1 }, uFill: { value: 0 }, uT: { value: 0 }, uBMin: { value: new THREE.Vector3(-50, -50, -50) }, uBMax: { value: new THREE.Vector3(50, 50, 50) }, uBPos: { value: new THREE.Vector3() }, uAim: { value: new THREE.Vector4(0, -99, 0, .02) }, uCan: { value: new THREE.Vector4(0, -99, 0, .1) }, uAimV: { value: new THREE.Vector3(0, 1, 0) }, uAimN: { value: new THREE.Vector3(0, 0, 1) }, uAimK: { value: new THREE.Vector2() }, uAimS: { value: new THREE.Vector4(1, 1, 0, 0) }, uAimC: { value: new THREE.Vector4() }, uAimH: { value: new THREE.Vector4(4, 0, 0, 0) } }; }

// opts: { baked:'map'|'vertex'|null, vm: escala del horneado por vértice, surface, macro, boxed }
export function patch(mat, env, o = {}) {
  if (o.glass) Object.assign(mat, { transparent: true, depthWrite: true, alphaTest: 0, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  mat.defines = { ...(mat.defines || {}) }; const D = mat.defines;
  if (o.baked) D.BAKED = 1; if (o.baked === 'vertex') D.VBAKE = 1; if (o.atlas) { D.PAINTED = 1; Object.assign(D, o.atlas.defs); } if (o.decal) D.DECAL = 1; if (o.surface) { D.SURFACE = 1; if (o.field) D.FIELD = 1; } if (o.macro) D.MACRO = 1; if (o.boxed) D.BOXED = 1; if (o.lift) D.LIFT = 1; if (o.wind) D[o.wind === 'leaf' ? 'WLEAF' : 'WCLOTH'] = D.WMOVE = 1; if (o.wear) D.WEAR = o.wear.toFixed(2); if (o.card) D.CARD = 1; if (o.glass) D.GLASS = 1;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, env, o.surface ? o.surface.uniforms : {}, { uMacro: { value: o.macro || 0 }, uVM: { value: o.vm || 1 }, uField: o.field || { value: null } }, o.card || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWPos;varying vec3 vWN;uniform float uT;\n#ifdef WMOVE\nvarying vec3 vWRest;\n#endif\n#ifdef VBAKE\nattribute vec3 bake;varying vec3 vBake;\n#endif\n#ifdef CARD\n${BEND}\n#endif`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n#ifdef CARD\nvec3 kPos;kBend(position.xy,kPos,objectNormal);\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef CARD\ntransformed=kPos;\n#endif\n#ifdef WLEAF\n{ vec3 q=floor(position*2.5);float k=min(1.,max(position.y,0.)*2.)*.022*(1.+.6*sin(uT*.37+position.x*.1));transformed+=k*vec3(sin(uT*1.9+q.x*1.7+q.y*2.3),.5*sin(uT*2.7+q.z*3.1),cos(uT*1.6+q.z*1.9+q.y)); }\n#endif\n#ifdef WCLOTH\nif(uv.x>99.5){ float k=uv.y,g=.65+.35*sin(uT*.43+position.x*.2);transformed+=g*k*k*.13*vec3(sin(uT*1.7+position.x*1.3+k*2.2),.18*sin(uT*3.1+position.z*2.),cos(uT*1.45+position.z*1.4+k*2.)); }\n#endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n#ifdef USE_INSTANCING\nvWPos=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;vWN=mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal;\n#else\nvWPos=(modelMatrix*vec4(transformed,1.)).xyz;vWN=mat3(modelMatrix)*objectNormal;\n#endif\n#ifdef WMOVE\nvWRest=(modelMatrix*vec4(position,1.)).xyz;\n#endif\n#ifdef VBAKE\nvBake=bake;\n#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <envmap_physical_pars_fragment>', ENV)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + SURF)
      // el reflejo del vidrio no depende de lo transparente que sea: se suma entero
      .replace('#include <opaque_fragment>', o.glass ? 'float gA=diffuseColor.a;gl_FragColor=vec4(totalDiffuse*gA+totalSpecular+totalEmissiveRadiance*gA,gA+(1.-gA)*clamp(dot(totalSpecular,vec3(.333)),0.,.6));' : '#include <opaque_fragment>')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef PAINTED\nif(wpCov>.01)normal=normalize(mix(normal,nonPerturbedNormal,wpCov*mix(.45,.8,wpMetal)));\n#endif')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef PAINTED\ntotalEmissiveRadiance*=1.-wpCov;\n#endif')
      .replace('#include <lights_fragment_maps>', '#ifdef VBAKE\nirradiance+=vBake*vBake*uVM*PI;\n#endif\n#ifdef BAKED\nirradiance*=1.+uFill*exp(-dot(irradiance,vec3(.333))*.95);\n#endif\n' + LIGHTS + '\n#ifdef PAINTED\nif(wpMetal>.02){ vec3 V=normalize(cameraPosition-vWPos),R=reflect(-V,normalize(vWN));vec2 g=wpMM;float k=sin(R.y*7.+R.x*2.5+R.z*2.5+(wf(g*1.7)-.5)*2.2)*.5+.5;float sp=step(.985,wh(floor(g*420.)))*k;float li=dot(irradiance,vec3(.2126,.7152,.0722))/PI;totalEmissiveRadiance+=wpCol*mix(vec3(li),irradiance/PI,.35)*vec3(.96,1.,1.07)*wpMetal*(.62+1.7*k*k+sp*2.2); }\nif(wpNeon>.01)totalEmissiveRadiance+=wpCol*wpNeon*(.06+.3*min(1.,dot(irradiance,vec3(.33))/PI));\n#endif');
  };
  mat.customProgramCacheKey = () => JSON.stringify(D); return mat;
}
