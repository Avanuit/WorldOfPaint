// Lo que se mueve en cada lugar: bandadas, tráfico, luces de la ciudad y el balón de la cancha.
import * as THREE from 'three';

const still = m => { m.frustumCulled = false; m.raycast = () => {}; return m; };

// bandada que da vueltas sobre el barrio; el aleteo va en el sombreador
export function birds(scene, { n = 16, at = [0, 22, 20], r = 34, col = '#1b1d22' } = {}) {
  const g = new THREE.BufferGeometry(), P = [], K = [], F = []; for (let i = 0; i < n; i++) { const f = [Math.random() * .5, (Math.random() - .5) * 7, (Math.random() - .5) * 5, .8 + Math.random() * .4]; for (const [x, z, w] of [[0, .2, 0], [0, -.22, 0], [.5, -.05, 1], [0, -.22, 0], [0, .2, 0], [-.5, -.05, 1]]) { P.push(x, 0, z); K.push(w); F.push(...f); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('w', new THREE.Float32BufferAttribute(K, 1)); g.setAttribute('f', new THREE.Float32BufferAttribute(F, 4)); const u = { t: { value: 0 }, c: { value: new THREE.Vector3(...at) }, r: { value: r }, k: { value: new THREE.Color(col) } };
  scene.add(still(new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, fragmentShader: 'uniform vec3 k;void main(){gl_FragColor=vec4(k,1.);}', vertexShader: 'attribute float w;attribute vec4 f;uniform float t,r;uniform vec3 c;vec3 path(float a){return c+vec3(cos(a)*r+sin(a*2.3)*r*.3,sin(a*1.7)*3.,sin(a)*r*.8+cos(a*1.9)*r*.2);}void main(){float a=t*.11+f.x*.3;vec3 p=path(a),d=normalize(path(a+.02)-p),s=normalize(cross(vec3(0,1,0),d));p+=s*f.y+vec3(0,f.z*.5,0)+d*f.z*1.4;float fl=sin(t*9.*f.w+f.x*40.)*smoothstep(-.4,.5,sin(t*.6+f.x*20.));p+=s*position.x*(1.-.25*abs(fl)*w)+d*position.z+vec3(0,1,0)*fl*w*.3;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}' }))));
  return t => { u.t.value = t; };
}

const DOT = 'varying vec3 c;varying float o;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*(exp(-d*d*9.)+.22*exp(-d*d*2.6))*smoothstep(1.,.7,d)*o,1.);}', SPRITE = (u, vs) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u, vertexShader: vs, fragmentShader: DOT });
// farolas, puente y laderas encendidas: un punto por luz
export function lights(scene, L, k = 1) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(L.flatMap(l => l.slice(0, 3)), 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(L.flatMap(l => l.slice(3, 7)), 4)); const u = { t: { value: 0 }, k: { value: k } };
  scene.add(still(new THREE.Points(g, SPRITE(u, 'attribute vec4 q;uniform float t,k;varying vec3 c;varying float o;void main(){vec4 v=viewMatrix*vec4(position,1.);float z=-v.z;c=q.rgb*q.rgb;o=k*(.8+.2*sin(t*(2.+fract(position.x*3.7)*3.)+position.x*9.+position.z))*mix(1.,.55,smoothstep(80.,330.,z));gl_PointSize=clamp(q.w*1250./z,2.2,64.);gl_Position=projectionMatrix*v;}'))));
  return t => { u.t.value = t; };
}
// coches en la noche: blancos si vienen, rojos si se van
export function traffic(scene, T) {
  const A = [], B = [], F = []; for (const [ax, ay, az, bx, by, bz, d, n, v] of T) for (let i = 0; i < n; i++) { const f = Math.random(), a = d > 0 ? [ax, ay, az] : [bx, by, bz], b = d > 0 ? [bx, by, bz] : [ax, ay, az]; for (const s of [-.7, .7]) { A.push(...a); B.push(...b); F.push(f, v * (.85 + .3 * f), s); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); g.setAttribute('b', new THREE.Float32BufferAttribute(B, 3)); g.setAttribute('f', new THREE.Float32BufferAttribute(F, 3)); const u = { t: { value: 0 } };
  scene.add(still(new THREE.Points(g, SPRITE(u, 'attribute vec3 b,f;uniform float t;varying vec3 c;varying float o;void main(){vec3 d=b-position;float L=length(d);d/=L;float s=fract(f.x+t*f.y/L);vec3 p=position+d*s*L+cross(d,vec3(0,1,0))*f.z;float w=step(0.,dot(cameraPosition-p,d));c=mix(vec3(1.,.08,.04),vec3(1.,.93,.78),w);vec4 v=viewMatrix*vec4(p,1.);o=mix(.8,1.5,w)*smoothstep(0.,.03,s)*smoothstep(1.,.97,s);gl_PointSize=clamp(mix(1100.,1500.,w)/-v.z,2.,40.);gl_Position=projectionMatrix*v;}'))));
  return t => { u.t.value = t; };
}

const blob = (w, h, o = .55) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, `rgba(0,0,0,${o})`); g.addColorStop(.55, `rgba(0,0,0,${o * .6})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const m = still(new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }))); m.renderOrder = 6; return m; };
// coches que pasan por la calle
export function cars(scene, { z, turn, x = [-62, 62], y = -.06, cols = ['#c9a227', '#7d1d1a', '#e4e0d6', '#23456b'] }) {
  if (turn) { const g = new THREE.Group(); g.rotation.y = Math.PI / 2; scene.add(g); scene = g; }   // calle que cruza
  const s = new THREE.Shape([[-2.05, .35], [-2.1, .78], [-1.95, .92], [-1, .97], [-.45, 1.42], [.75, 1.45], [1.45, .98], [2, .92], [2.08, .7], [2.05, .35]].map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelSize: .06, bevelThickness: .08, bevelSegments: 2 }).translate(0, 0, -.75), w = new THREE.Shape([[-.86, .99], [-.42, 1.35], [.72, 1.38], [1.28, 1.01]].map(p => new THREE.Vector2(...p))), gw = new THREE.ExtrudeGeometry(w, { depth: 1.68, bevelEnabled: false }).translate(0, 0, -.84), wh = new THREE.CylinderGeometry(.32, .32, .2, 20).rotateX(Math.PI / 2), dark = new THREE.MeshStandardMaterial({ color: '#0b0d10', roughness: .12 }), tyre = new THREE.MeshStandardMaterial({ color: '#0a0a0a', roughness: .8 });
  const mk = c => { const o = new THREE.Group(), b = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: c, roughness: .3, metalness: .1 })); o.add(b, new THREE.Mesh(gw, dark)); o.w = [-1.3, 1.28].flatMap(x => [-.75, .75].map(z => { const m = new THREE.Mesh(wh, tyre); m.position.set(x, .32, z); return m; })); o.add(...o.w); const k = blob(5.2, 2.6, .8); k.position.y = .012; o.add(k); o.traverse(m => { m.raycast = () => {}; }); o.visible = false; scene.add(o); return o; };
  const C = cols.map(mk); let on = null, wait = 2.5, last = 0; return t => { const dt = Math.min(.05, t - last); last = t; if (!on) { wait -= dt; if (wait > 0) return; on = C[Math.random() * C.length | 0]; on.d = Math.random() < .5 ? 1 : -1; on.v = 7 + Math.random() * 4; on.rotation.y = on.d > 0 ? 0 : Math.PI; on.position.set(on.d > 0 ? x[0] : x[1], y, z); on.visible = true; } on.position.x += on.d * on.v * dt; on.w.forEach(w => { w.rotation.z -= on.v * dt / .32; }); if (on.position.x > x[1] || on.position.x < x[0]) { on.visible = false; on = null; wait = 4 + Math.random() * 9; } };
}

// balón: se empuja al caminar y rebota en lo que encuentra
export function ball(scene, solid, at, sound) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#b6511d'; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 5200; i++) { x.fillStyle = `rgba(60,20,5,${Math.random() * .22})`; x.fillRect(Math.random() * 512, Math.random() * 256, 2, 2); } x.strokeStyle = '#17100c'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 128); x.lineTo(512, 128); for (const u of [0, 256, 512]) { x.moveTo(u, 0); x.lineTo(u, 256); } x.stroke(); for (const u of [128, 384]) { x.beginPath(); x.ellipse(u, 128, 62, 104, 0, 0, 7); x.stroke(); }
  const T = new THREE.CanvasTexture(c); T.colorSpace = THREE.SRGBColorSpace; const R = .122, m = still(new THREE.Mesh(new THREE.SphereGeometry(R, 28, 18), new THREE.MeshStandardMaterial({ map: T, roughness: .62 }))), sh = blob(.5, .5, .6), v = new THREE.Vector3(), ray = new THREE.Raycaster(), d = new THREE.Vector3(), q = new THREE.Quaternion(), ax = new THREE.Vector3(), me = new THREE.Vector3(1e3, 0, 0); ray.firstHitOnly = true; m.position.set(...at); m.position.y = R; scene.add(m, sh); let last = 0;
  return (t, cam) => {
    const dt = Math.min(.033, t - last); last = t; if (!cam || dt <= 0) return; const p = m.position, dx = p.x - cam.position.x, dz = p.z - cam.position.z, l = Math.hypot(dx, dz), sp = Math.hypot(cam.position.x - me.x, cam.position.z - me.z) / dt; me.copy(cam.position);
    if (l < .5 && l > .001 && cam.position.y < 2.4 && sp > .15 && sp < 9 && p.y < .6) { const k = Math.min(6.5, sp * 1.7 + .8); v.x = dx / l * k; v.z = dz / l * k; v.y += k * .28; }
    if (v.lengthSq() < 4e-4 && p.y <= R + .002) { sh.position.set(p.x, .012, p.z); return; } v.y -= 9.8 * dt; const h = Math.hypot(v.x, v.z), st = h * dt;
    if (h > .01) { ray.set(p, d.set(v.x / h, 0, v.z / h)); ray.far = R + st; const o = ray.intersectObjects(solid, false)[0]; if (o) { const n = o.face.normal, b = v.x * n.x + v.z * n.z; if (b < 0) { v.x -= n.x * b * 1.6; v.z -= n.z * b * 1.6; sound?.(h); } } }
    p.addScaledVector(v, dt); if (p.y < R) { p.y = R; if (v.y < -.9) { sound?.(-v.y); v.y *= -.68; } else v.y = 0; const f = Math.exp(-dt * .75); v.x *= f; v.z *= f; }
    ax.set(v.z, 0, -v.x); const w = ax.length(); if (w > .001) m.quaternion.premultiply(q.setFromAxisAngle(ax.divideScalar(w), w * dt / R)); const s = 1 / (1 + (p.y - R) * 1.4); sh.position.set(p.x, .012, p.z); sh.scale.setScalar(.7 + .6 / (.5 + s)); sh.material.opacity = s;
  };
}
