// La forma del cartón, compartida por el spray (qué tapa), el material (qué se ve) y la sombra.
// Distancias en metros desde el centro: negativo es cartón, positivo es aire por donde pasa la pintura.
export const MAXK = 8, EXT = .05;   // EXT: lo que la cinta sobresale del cartón
export const KSD = `
precision highp sampler2DArray;uniform sampler2DArray uKT;
float kBox(vec2 p,vec2 b){vec2 d=abs(p)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}
// S: medio ancho, medio alto, tipo, capa · P: datos del hueco
float kSd(vec2 m,vec4 S,vec4 P){float c=kBox(m,S.xy),h=-1e3;
  if(S.z<.5){float y=P.w>0.?abs(m.y)-P.w:m.y;h=P.z-kBox(vec2(m.x,y),P.xy-P.z);}                        // ranura, simple o doble
  else if(S.z<1.5){vec2 q=clamp(m/(2.*S.xy)+.5,0.,1.);q.y=1.-q.y;h=(texture(uKT,vec3(q*P.xy,S.w)).r*255.-128.)/127.*P.z;}   // recorte propio
  else if(S.z<2.5){}                                                                                  // borde recto
  else if(S.z<3.5)h=P.x-length(m);                                                                    // círculo
  else{vec2 u=abs(vec2(m.x+m.y,m.x-m.y))*.70711;h=min(P.y-abs(length(m)-P.x),min(u.x,u.y)-P.z);}       // aro con cuatro puentes
  return max(c,h);}
// tiras de cinta: esquinas y cada 75 cm
float kTape(vec2 m,vec4 S,float k){vec2 b=S.xy,a=abs(m);if(S.z>1.5&&S.z<2.5)a.y=-m.y;float z=k*clamp(min(b.x,b.y)/.13,.5,1.);if(z<.02)return 1.;vec2 p=a-b+.009*z;p=vec2(p.x+p.y,p.y-p.x)*.70711;float t=kBox(p,vec2(.016,.047)*z),n=floor(b.x*2./.75);
  if(n>.5){float P=2.*b.x/(n+1.),i=clamp(floor((m.x+b.x)/P+.5),1.,n);t=min(t,kBox(vec2(m.x+b.x-P*i,a.y-b.y+.013),vec2(.016,.036)*z));}
  n=floor(b.y*2./.9);if(n>.5){float P=2.*b.y/(n+1.),i=clamp(floor((m.y+b.y)/P+.5),1.,n);t=min(t,kBox(vec2(m.y+b.y-P*i,a.x-b.x+.013),vec2(.016,.036)*z));}return t;}`;
// cuánta pintura deja pasar lo que hay pegado encima
export const KMASK = `${KSD}
uniform int uKn,uK0;uniform vec4 uKU[${MAXK}],uKV[${MAXK}],uKW[${MAXK}],uKS[${MAXK}],uKP[${MAXK}];uniform float uKe;
float kPass(vec3 P,vec3 N){float a=1.;vec4 w=vec4(P,1.);for(int i=0;i<${MAXK};i++){if(i>=uKn)break;if(i<uK0||dot(N,uKW[i].xyz)<.6||abs(dot(w,uKW[i]))>.3)continue;vec2 m=vec2(dot(w,uKU[i]),dot(w,uKV[i]));if(any(greaterThan(abs(m),uKS[i].xy+${EXT.toFixed(2)})))continue;a*=smoothstep(-.3*uKe,.7*uKe,min(kSd(m,uKS[i],uKP[i]),kTape(m,uKS[i],1.)));}return a;}`;
