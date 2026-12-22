// Materiales PBR con luz horneada (Cycles), reflejos con corrección de caja y la capa de pintura encima.
import * as THREE from 'three';
import { KSD } from './cardsdf.js';

const C = THREE.ShaderChunk;
const LIGHTS = C.lights_fragment_maps
  .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', `
    #ifdef FIELD
      // el horneado vale cero sobre lo que era negro (gomas, ranuras): pintado, recibe la luz que llega a esa zona.
      // Las sombras de verdad, que nunca bajan tanto, se respetan.
      if(wpCov>.01&&wpS>.5){ vec3 fl=texture2D(uField,wpUV.xy).rgb;float r=dot(irradiance,vec3(.333))/max(dot(fl,vec3(.333)),1e-4);irradiance=mix(irradiance,max(irradiance,fl*.85),wpCov*(1.-smoothstep(.2,.4,r))); }
    #endif
    #if defined(PAINTED) && defined(BAKED)
      if(wpLf>0.){ float r=dot(irradiance,vec3(.333))/wpLf;irradiance=mix(irradiance,max(irradiance,vec3(wpLf*.85)),wpCov*(1.-smoothstep(.2,.4,r))); }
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
        { vec3 rv=reflectVec+vec3(equal(reflectVec,vec3(0.)))*1e-4;rv=mix(rv,sign(rv)*1e-4,vec3(lessThan(abs(rv),vec3(1e-4))));vec3 a=(uBMax+.05-vWPos)/rv,b=(uBMin-.05-vWPos)/rv,m=max(a,b);float t=min(min(m.x,m.y),m.z);reflectVec=normalize(vWPos+reflectVec*t-uBPos); }
      #endif`);

const PARS = `
varying vec3 vWPos;varying vec3 vWN;
#ifdef VBAKE
varying vec3 vBake;uniform float uVM;
#endif
uniform vec3 uBL,uBMin,uBMax,uBPos;uniform float uOcc,uSpec,uAmb,uFill;
float wpMetal=0.;float wpShade=1.;float wpCov=0.;float wpNeon=0.;float wpDull=0.;vec3 wpCol=vec3(0.);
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
uniform sampler2D uAt,uAtM,uAtT;uniform vec3 uAtMin,uAtDim;uniform vec2 uAtS;uniform float uAtOn;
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
{ vec3 dX=dFdx(vWPos),dY=dFdy(vWPos),gN=normalize(cross(dX,dY));vec4 p=vec4(0.),f=vec4(0.);float e=0.;
  #ifdef CARD
  wpS=1.;wpUV=vec3((vK+kX)/(2.*kX),0.);wpMM=vK;if(gl_FrontFacing&&uPOn>.5){ p=texture2D(uPaint,wpUV.xy);if(p.a>.002){f=texture2D(uPaintM,wpUV.xy);e=texture2D(uPaint,wpUV.xy+vec2(0.,uPPx.y*1.5)).a-texture2D(uPaint,wpUV.xy-vec2(0.,uPPx.y*1.5)).a;} }
  #elif defined(SURFACE)
  wpUV=(uPM*vec4(vWPos,1.)).xyz;
  if(wpUV.x>0.&&wpUV.x<1.&&wpUV.y>0.&&wpUV.y<1.&&abs(wpUV.z)<max(uPD,WPREACH)&&dot(normalize(vWN),uPN)>WPMIN){
    wpMM=wpUV.xy*uPS;wpS=step(.5,dot(gN,uPN));
    if(uPOn>.5){ p=texture2D(uPaint,wpUV.xy);if(p.a>.002){f=texture2D(uPaintM,wpUV.xy);e=texture2D(uPaint,wpUV.xy+vec2(0.,uPPx.y*1.5)).a-texture2D(uPaint,wpUV.xy-vec2(0.,uPPx.y*1.5)).a;} } }
  #endif
  // el resto del mundo: baldosa de la cara y el cubo en que cae el punto
  if(wpS<.5&&uAtOn>.5){ vec3 q=vWPos+AT_OFF,c=floor(q),r=c-uAtMin;
    if(all(greaterThanEqual(r,vec3(0.)))&&all(lessThan(r,uAtDim))){ vec3 a=abs(gN);float ax=a.x>=a.y&&a.x>=a.z?(gN.x<0.?1.:0.):a.y>=a.z?(gN.y<0.?3.:2.):(gN.z<0.?5.:4.);
      ivec3 e=ivec3(ax<1.5?1:0,ax>1.5&&ax<3.5?1:0,ax>3.5?1:0),D=ivec3(uAtDim)*(e*(int(AT_DZ)-1)+1);float z=dot(q,vec3(e))*AT_DZ,fz=fract(z);vec3 l=q-c;
      vec2 m=ax<1.5?l.zy:ax<3.5?l.xz:l.xy,gx=ax<1.5?dX.zy:ax<3.5?dX.xz:dX.xy,gy=ax<1.5?dY.zy:ax<3.5?dY.xz:dY.xy;gx*=AT_IN;gy*=AT_IN;gx*=min(1.,18./max(length(gx),1e-4));gy*=min(1.,18./max(length(gy),1e-4));
      ivec3 b=ivec3(r)*(1-e)+e*(int(floor(z))-int(dot(uAtMin,vec3(e)))*int(AT_DZ));
      // la capa propia y la vecina más cercana; cada téxel recuerda su profundidad exacta
      for(int k=0;k<2;k++){ int o=k==0?0:(fz>.5?1:-1);ivec3 h=b+e*o;if(any(lessThan(h,ivec3(0)))||any(greaterThanEqual(h,D)))continue;int id=AT_SPAN*int(ax)+h.x+D.x*(h.y+D.y*h.z);
        vec4 t=texelFetch(uAtT,ivec2(id%AT_TW,id/AT_TW),0);if(t.a<.5)continue;
        vec2 uv=(floor(t.rg*255.+.5)*AT_TILE+AT_GUT+m*AT_IN)*uAtS;vec4 p2=textureGrad(uAt,uv,gx*uAtS,gy*uAtS);if(p2.a<=.002)continue;
        vec4 f2=textureGrad(uAtM,uv,gx*uAtS,gy*uAtS);float ia=1./max(f2.a,.004),mr=f2.r*ia*2.-1.,zd=abs(f2.b*ia*3.-1.+float(o)-fz)/AT_DZ,zw=1.-smoothstep(.055,.085,zd);
        f2=vec4(max(0.,mr-.01)*f2.a,f2.g,max(0.,-mr-.01)*f2.a,f2.a)*zw;p2*=zw;p=p2+p*(1.-p2.a);f=f2+f*(1.-f2.a);wpMM=m+(ax<1.5?c.zy:ax<3.5?c.xz:c.xy);wpLf=max(wpLf,t.b*t.b*16.); } } }
  float a=p.a;
  if(a>.002){ vec3 c=p.rgb/a,g=f.rgb/max(f.a,.004);
    { // la trama de gotas se define por debajo del téxel cuando estás cerca
      float fp=length(fwidth(vWPos)),n=.62*wh(floor(wpMM*1150.))+.38*wh(floor(wpMM*560.)+9.);a=mix(a,smoothstep(n-.2,n+.2,a),4.*a*(1.-a)*.22*(1.-smoothstep(.0012,.003,fp)));a=1.-pow(1.-min(a,1.),1.+1.1*a*a*a); }
    wpDull=a*(1.-g.r)*smoothstep(.1,.6,g.g);wpCol=pow(c,vec3(2.2));wpCov=a;wpMetal=g.r*a;wpNeon=g.b*a;
    diffuseColor.rgb=mix(diffuseColor.rgb,wpCol,a);roughnessFactor=mix(roughnessFactor,g.g,a);metalnessFactor=mix(metalnessFactor,g.r,a);diffuseColor.rgb*=1.-e*.10*a; }
  #ifdef DECAL
  diffuseColor.a*=1.-smoothstep(.0,.75,wpCov);
  #ifdef WEAR
  // desgaste: la pintura vieja salta con el roce y el sol
  { vec3 w=abs(vWN);vec2 q=w.y>max(w.x,w.z)?vWPos.xz:(w.x>w.z?vWPos.zy:vWPos.xy);diffuseColor.a*=1.-WEAR*(smoothstep(.60,.70,wf(q*2.6)+.10*wn(q*46.))*.9+.12*wn(q*90.));if(diffuseColor.a<.02)discard; }
  #endif
  #else
  if(diffuseColor.a<1.)diffuseColor.a=mix(diffuseColor.a,1.,wpCov);
  // sombra de la lata y guía del trazo, en el mundo
  if(uAimK.x+uAimK.y>.001){ vec3 s=vWPos-uCan.xyz;float dv=dot(s,uAimV);s-=uAimV*dv*.5;wpShade=1.-uAimK.y*exp(-dot(s,s)/(uCan.w*uCan.w))*step(.1,dot(gN,uAimN));
    // la mira enseña lo que va a salir: forma, ancho, borde y carga; el círculo de puntos es el flare de la cap
    vec3 ap=vWPos-uAim.xyz,au=cross(uAimV,uAimN);vec2 aq=vec2(dot(ap,au),dot(ap,uAimV));aq=vec2(uAimS.y*aq.x+uAimS.z*aq.y,(uAimS.y*aq.y-uAimS.z*aq.x)/uAimS.x);
    float ar=length(aq),fw=fwidth(ar)*1.3,al=ar/uAim.w,aw=uAimK.x*step(.1,dot(gN,uAimN))*step(abs(dot(ap,uAimN)),.15),at=atan(aq.y,aq.x)*.15915;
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
  mat.defines = { ...(mat.defines || {}) }; const D = mat.defines;
  if (o.baked) D.BAKED = 1; if (o.baked === 'vertex') D.VBAKE = 1; if (o.atlas) { D.PAINTED = 1; Object.assign(D, o.atlas.defs); } if (o.decal) D.DECAL = 1; if (o.surface) { D.SURFACE = 1; D.WPREACH = (o.reach || 0).toFixed(2); D.WPMIN = (o.min ?? -.2).toFixed(2); if (o.field) D.FIELD = 1; } if (o.macro) D.MACRO = 1; if (o.boxed) D.BOXED = 1; if (o.wind) D[o.wind === 'leaf' ? 'WLEAF' : 'WCLOTH'] = 1; if (o.wear) D.WEAR = o.wear.toFixed(2); if (o.card) D.CARD = 1;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, env, o.surface ? o.surface.uniforms : {}, { uMacro: { value: o.macro || 0 }, uVM: { value: o.vm || 1 }, uField: o.field || { value: null } }, o.card || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWPos;varying vec3 vWN;uniform float uT;\n#ifdef VBAKE\nattribute vec3 bake;varying vec3 vBake;\n#endif\n#ifdef CARD\n${BEND}\n#endif`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n#ifdef CARD\nvec3 kPos;kBend(position.xy,kPos,objectNormal);\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef CARD\ntransformed=kPos;\n#endif\n#ifdef WLEAF\n{ vec3 q=floor(position*2.5);float k=min(1.,max(position.y,0.)*2.)*.022*(1.+.6*sin(uT*.37+position.x*.1));transformed+=k*vec3(sin(uT*1.9+q.x*1.7+q.y*2.3),.5*sin(uT*2.7+q.z*3.1),cos(uT*1.6+q.z*1.9+q.y)); }\n#endif\n#ifdef WCLOTH\nif(uv.x>99.5){ float k=uv.y,g=.65+.35*sin(uT*.43+position.x*.2);transformed+=g*k*k*.13*vec3(sin(uT*1.7+position.x*1.3+k*2.2),.18*sin(uT*3.1+position.z*2.),cos(uT*1.45+position.z*1.4+k*2.)); }\n#endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n#ifdef USE_INSTANCING\nvWPos=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;vWN=mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal;\n#else\nvWPos=(modelMatrix*vec4(transformed,1.)).xyz;vWN=mat3(modelMatrix)*objectNormal;\n#endif\n#ifdef VBAKE\nvBake=bake;\n#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <envmap_physical_pars_fragment>', ENV)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + SURF)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef PAINTED\nif(wpCov>.01)normal=normalize(mix(normal,nonPerturbedNormal,wpCov*mix(.45,.8,wpMetal)));\n#endif')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef PAINTED\ntotalEmissiveRadiance*=1.-wpCov;\n#endif')
      .replace('#include <lights_fragment_maps>', '#ifdef VBAKE\nirradiance+=vBake*vBake*uVM*PI;\n#endif\n#ifdef BAKED\nirradiance*=1.+uFill*exp(-dot(irradiance,vec3(.333))*.95);\n#endif\n' + LIGHTS + '\n#ifdef PAINTED\nif(wpMetal>.02){ vec3 V=normalize(cameraPosition-vWPos),R=reflect(-V,normalize(vWN));vec2 g=wpMM;float k=sin(R.y*7.+R.x*2.5+R.z*2.5+(wf(g*1.7)-.5)*2.2)*.5+.5;float sp=step(.985,wh(floor(g*420.)))*k;float li=dot(irradiance,vec3(.2126,.7152,.0722))/PI;totalEmissiveRadiance+=wpCol*mix(vec3(li),irradiance/PI,.35)*vec3(.96,1.,1.07)*wpMetal*(.62+1.7*k*k+sp*2.2); }\nif(wpNeon>.01)totalEmissiveRadiance+=wpCol*wpNeon*(.06+.3*min(1.,dot(irradiance,vec3(.33))/PI));\n#endif');
  };
  mat.customProgramCacheKey = () => JSON.stringify(D); return mat;
}
