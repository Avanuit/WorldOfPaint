// Cartones: se desenrollan sobre el muro, se sujetan con cinta, tapan la pintura y se despegan cuando quieras.
import * as THREE from 'three';
import { patch } from './material.js';
import { Surface } from './spray.js';
import { MAXK, EXT, KSD } from './cardsdf.js';

const TS = 1024, LAYERS = 14, clamp = THREE.MathUtils.clamp, ease = t => t * t * (3 - 2 * t), out = t => 1 - (1 - t) ** 3, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TYPE = { linea: 0, doble: 0, img: 1, borde: 2, circulo: 3, aro: 4 };

// medidas del cartón a partir de lo que ha elegido el jugador
export function plan(def, A, B, n) {   // reglas: de A a B sobre el plano de normal n
  const t = def.t, pad = clamp(.055 + t * .35, .065, .16); let u = B.clone().sub(A), L = u.length(); if (L < 1e-4) u.set(1, 0, 0); u.normalize(); if (def.k === 'circulo' || def.k === 'aro') { const R = Math.max(.03, L), e = R + (def.k === 'aro' ? t / 2 : 0) + pad; u = def.u.clone(); return { c: A.clone(), u, w: e, h: e, type: TYPE[def.k], P: def.k === 'aro' ? [R, Math.min(t / 2, R * .9), clamp(t * .12, .006, .03), 0] : [R, 0, 0, 0], size: R * 2 }; }
  L = Math.max(L, .06); const c = A.clone().addScaledVector(u, L / 2); if (def.k === 'borde') { const h = clamp(.09 + t * .8, .12, .5); return { c: c.addScaledVector(n.clone().cross(u), -h), u, w: L / 2, h, type: 2, P: [0, 0, 0, 0], size: L }; }
  const off = def.k === 'doble' ? t * .5 + Math.max(.006, t * .45) : 0; return { c, u, w: L / 2 + pad, h: t / 2 + off + pad, type: 0, P: [L / 2, t / 2, Math.min(.003, t * .15), off], size: L };
}
export const sheet = (def, c, u, h, layer) => { const H = h / 2, W = H * def.w / def.h; return { c: c.clone(), u: u.clone(), w: W, h: H, type: 1, layer, P: [def.w / TS, def.h / TS, 2 * W / def.w * (Math.max(def.w, def.h) / 32), 0], size: h }; };

export class Cards {
  constructor(renderer, world, sp, sound) {
    Object.assign(this, { r: renderer, world, sp, sound, list: [], live: [], n: 0, keys: [], used: 0 }); world.cards = this.list;
    this.none = new THREE.DataArrayTexture(new Uint8Array(1), 1, 1, 1); this.none.format = THREE.RedFormat; this.none.needsUpdate = true; this.uT = { value: this.none }; sp.setCards(this.list, this.uT);
    const u = this.gU = { uKT: this.uT, S: { value: new THREE.Vector4(.1, .1, 0, 0) }, P: { value: new THREE.Vector4() }, C: { value: new THREE.Color() }, t: { value: 0 }, bad: { value: 0 } };
    this.ghost = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: u,
      vertexShader: `uniform vec4 S;varying vec2 m;void main(){m=position.xy*(S.xy+${EXT});gl_Position=projectionMatrix*modelViewMatrix*vec4(m,0.,1.);}`,
      fragmentShader: `${KSD}uniform vec4 S,P;uniform vec3 C;uniform float t,bad;varying vec2 m;void main(){float d=kSd(m,S,P),o=kBox(m,S.xy),w=(fwidth(m.x)+fwidth(m.y))*.75;float card=smoothstep(w,-w,d),hole=smoothstep(w,-w,o)*(1.-card),line=smoothstep(w*1.6,w*.4,abs(d)),dash=step(.5,fract((m.x+m.y)*22.-t*.8)),rim=smoothstep(w*1.6,w*.4,abs(o))*dash;
        vec3 k=mix(vec3(.52,.335,.175),vec3(.8,.1,.06),bad);vec4 c=vec4(k,.62*card);c=mix(c,vec4(C,.55),hole*.9);c=mix(c,vec4(1.),max(line*.95,rim*.8));if(c.a<.01)discard;gl_FragColor=c;}` }));
    this.ghost.visible = false; this.ghost.renderOrder = 7; this.ghost.frustumCulled = false; this.ghost.matrixAutoUpdate = false;
    // sello impreso en los cartones grandes
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.font = '700 58px "Stardos Stencil", Impact, sans-serif'; x.fillText('FRÁGIL', 26, 84); x.font = '700 31px "Stardos Stencil", Impact, sans-serif'; x.fillText('ESTE LADO ARRIBA', 26, 132); x.fillText('N.º 74 · 400 ML', 26, 176); x.lineWidth = 11; x.strokeStyle = '#fff'; for (const X of [370, 446]) { x.beginPath(); x.moveTo(X, 178); x.lineTo(X, 60); x.moveTo(X - 28, 92); x.lineTo(X, 58); x.lineTo(X + 28, 92); x.stroke(); } x.fillRect(338, 196, 140, 11); this.ink = new THREE.CanvasTexture(c); this.ink.anisotropy = 4;
  }
  // cada recorte ocupa una capa de la textura; se reutiliza la que lleva más tiempo sin usarse
  layer(key, sdf, w, h) {
    if (this.uT.value === this.none) { const t = new THREE.DataArrayTexture(new Uint8Array(TS * TS * LAYERS), TS, TS, LAYERS); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; this.uT.value = t; }
    const t = this.uT.value; let i = this.keys.findIndex(k => k?.key === key); if (i < 0) { const busy = new Set(this.live.filter(c => c.type === 1).map(c => c.layer)); i = -1; for (let q = 0; q < LAYERS; q++) if (!busy.has(q) && (i < 0 || (this.keys[q]?.t || 0) < (this.keys[i]?.t || 0))) i = q; const d = t.image.data, o = TS * TS * i; for (let y = 0; y < TS; y++) { const s = Math.min(y, h - 1) * w; d.set(sdf.subarray(s, s + w), o + y * TS); if (w < TS) d.fill(sdf[s + w - 1], o + y * TS + w, o + (y + 1) * TS); } t.addLayerUpdate(i); t.needsUpdate = true; this.keys[i] = { key }; }
    this.keys[i].t = ++this.used; return i;
  }
  preview(o, n, color, bad) { const g = this.ghost; g.visible = !!o; if (!o) return; const v = n.clone().cross(o.u).normalize(); this.gU.S.value.set(o.w, o.h, o.type, o.layer || 0); this.gU.P.value.set(...o.P); this.gU.C.value.copy(color); this.gU.bad.value = bad ? 1 : 0; g.matrix.makeBasis(o.u, v, n).setPosition(o.c.clone().addScaledVector(n, .012)); g.matrixWorldNeedsUpdate = true; }
  // relieve y luz del trozo de muro que queda debajo
  probe(o, n) {
    const W = this.world, v = n.clone().cross(o.u), gx = clamp(Math.ceil(o.w * 2 / .055), 4, 44), gy = clamp(Math.ceil(o.h * 2 / .055), 4, 20), F = new Float32Array(gx * gy * 4), ray = this.ray ||= new THREE.Raycaster(), back = n.clone().negate(), q = [0, 0, 0]; ray.firstHitOnly = true; ray.far = .95; let max = 0, ok = 0, lit = 0; const mean = [0, 0, 0]; W.pixels();
    for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) { const p = o.c.clone().addScaledVector(o.u, ((i + .5) / gx * 2 - 1) * o.w).addScaledVector(v, ((j + .5) / gy * 2 - 1) * o.h), k = (j * gx + i) * 4; F[k + 3] = 0; ray.set(p.addScaledVector(n, .4), back); const h = ray.intersectObjects(W.solid, false)[0]; if (!h) continue; const z = .4 - h.distance; if (z > -.13) ok++; if (z < .13) max = Math.max(max, z); if (h.face.normal.dot(n) > .5) { W.lum(h, q); F[k] = q[0]; F[k + 1] = q[1]; F[k + 2] = q[2]; F[k + 3] = 1; lit++; for (let e = 0; e < 3; e++) mean[e] += q[e]; } }
    for (let k = 0; k < F.length; k += 4) if (!F[k + 3]) for (let e = 0; e < 3; e++) F[k + e] = lit ? mean[e] / lit : 1; const H = new Uint16Array(F.length); for (let i = 0; i < F.length; i++) H[i] = THREE.DataUtils.toHalfFloat(F[i]); const t = new THREE.DataTexture(H, gx, gy, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return { t, max, ok: ok / (gx * gy) };
  }
  // s: plano donde se pega · from: de dónde sale el rollo
  stick(o, s, from) {
    const n = s.n.clone(), pr = this.probe(o, n); if (pr.ok < .5) { pr.t.dispose(); return null; } if (this.list.length >= MAXK) this.peel(this.list[0]);
    const id = 'carton' + ++this.n, u = o.u.clone().normalize(), v = n.clone().cross(u).normalize(), X = o.w + EXT, Y = o.h + EXT, z = pr.max + .004 + .003 * this.list.filter(k => k.n.dot(n) > .9).length, c = o.c.clone(), W = this.world;
    const card = new Surface({ id, name: 'Cartón', origin: c.clone().addScaledVector(u, -X).addScaledVector(v, -Y).toArray(), u: u.toArray(), v: v.toArray(), w: X * 2, h: Y * 2, ppm: 420, depth: .12 }, 4096); Object.assign(card, { c, u, v, n, S: new THREE.Vector4(o.w, o.h, o.type, o.layer || 0), P: new THREE.Vector4(...o.P), type: o.type, layer: o.layer, base: s, z, place: o });
    const strip = o.h / o.w < .4, L = X * 2, nx = clamp(Math.ceil(L / .018), 24, 260), g = new THREE.PlaneGeometry(X * 2, Y * 2, nx, strip ? 2 : clamp(Math.ceil(Y * 2 / .05), 8, 36)), bl = W.env.uBL.value, up = Math.max(.35, bl.dot(n)), sh = new THREE.Vector2(-bl.dot(u), -bl.dot(v)).divideScalar(up).multiplyScalar(.006 + z * .5).clampLength(0, .022);
    const U = card.U = { kS: { value: card.S }, kP: { value: card.P }, kB: { value: new THREE.Vector4(0, 0, .024, .0062) }, kD: { value: new THREE.Vector4(1, 0, -X, L) }, kX: { value: new THREE.Vector2(X, Y) }, kF: { value: 1 }, kId: { value: this.n * 1.37 }, uKT: this.uT, kInk: { value: this.ink } };
    const m = new THREE.MeshStandardMaterial({ roughness: .93, side: THREE.DoubleSide, alphaToCoverage: true, lightMap: pr.t, lightMapIntensity: 1 }); patch(m, W.env, { baked: 'map', surface: card, atlas: W.atlas, card: U }); card.mesh = new THREE.Mesh(g, m); card.mesh.frustumCulled = false; card.mesh.raycast = () => {};
    card.sh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, o: { value: sh }, k: { value: 0 } }, vertexShader: `uniform vec2 kX;varying vec2 m;void main(){m=position.xy*(kX+.05);gl_Position=projectionMatrix*modelViewMatrix*vec4(m,0.,1.);}`, fragmentShader: `${KSD}uniform vec4 kS,kP,kB,kD;uniform vec2 o;uniform float k;varying vec2 m;void main(){vec2 q=m-o;float d=min(kSd(q,kS,kP),kTape(q,kS,1.)),a=smoothstep(.013,-.006,d)*.62,s=dot(m,kD.xy)-kD.z;a*=smoothstep(.03,-.03,s-kB.y);if(kB.y<kD.w-.01)a=max(a,.5*exp(-pow((s-kB.y)/.07,2.))*smoothstep(.05,-.02,abs(m.y)-kS.y));gl_FragColor=vec4(0.,0.,0.,a*k);}` })); card.sh.renderOrder = 3; card.sh.raycast = () => {}; card.lm = pr.t;
    for (const [k, h] of [[card.mesh, z], [card.sh, z - .0025]]) { k.matrixAutoUpdate = false; k.matrix.makeBasis(u, v, n).setPosition(c.clone().addScaledVector(n, h)); W.scene.add(k); }
    card.M = card.mesh.matrix.clone(); card.from = from.clone(); card.t = 0; card.T = clamp(.42 + L * .3, .5, 1.7); card.st = 'fly'; this.list.push(card); this.live.push(card); this.sound?.card('roll', card.T, .22); return card;
  }
  peel(card) {
    if (!card || card.st === 'off') return; const i = this.list.indexOf(card); if (i >= 0) this.list.splice(i, 1); card.st = 'off'; card.t = 0; card.off = this.live.filter(k => k.st === 'off').length * .06; const X = card.S.x + EXT, Y = card.S.y + EXT, a = Y / X < .4 ? 0 : .42, D = [Math.cos(a), Math.sin(a)], half = X * D[0] + Y * D[1]; card.U.kD.value.set(D[0], D[1], -half, half * 2); card.U.kB.value.set(1, half * 2, clamp(.06 + half * .16, .07, .2), 2.45); card.T = clamp(.45 + half * .5, .55, 1.25); this.sound?.card('peel', card.T, card.off);
  }
  // cartón bajo un rayo que llega hasta la distancia d
  over(ray, d) { let b = null, m = 1e9; const p = V(), pl = new THREE.Plane(); for (const k of this.list) { const e = k.n.dot(ray.direction); if (e > -.03) continue; if (!ray.intersectPlane(pl.setFromNormalAndCoplanarPoint(k.n, k.c), p)) continue; const q = p.distanceTo(ray.origin); if (q > d + .3 || q > m + .02) continue; p.sub(k.c); if (Math.abs(p.dot(k.u)) < k.S.x + .01 && Math.abs(p.dot(k.v)) < k.S.y + .01) { b = k; m = q; } } return b; }
  drop(card) { this.sp.forget(card); this.world.scene?.remove(card.mesh, card.sh); for (const m of [card.mesh, card.sh]) { m.geometry.dispose(); m.material.dispose(); } card.lm.dispose(); card.dispose(); this.live.splice(this.live.indexOf(card), 1); }
  clear() { for (const k of [...this.live]) this.drop(k); this.list.length = 0; this.ghost.visible = false; }
  update(dt, now) {
    this.gU.t.value = now; for (const k of [...this.live]) {
      k.t += dt; const U = k.U, L = U.kD.value.w; if (k.st === 'fly') { const t = Math.min(1, k.t / .24), e = out(t); k.mesh.matrix.copy(k.M); const p = k.c.clone().addScaledVector(k.n, k.z).addScaledVector(k.u, -(1 - e) * 0), a = k.from.clone().addScaledVector(k.u, k.S.x); p.lerp(a, 1 - e).addScaledVector(k.n, Math.sin(t * Math.PI) * .05); k.mesh.matrix.setPosition(p); U.kB.value.y = 0; if (t >= 1) { k.st = 'roll'; k.t = 0; k.mesh.matrix.copy(k.M); } k.mesh.matrixWorldNeedsUpdate = true; }
      else if (k.st === 'roll') { const t = Math.min(1, k.t / k.T), e = ease(t) * .75 + t * .25; U.kB.value.y = e * L; k.sh.material.uniforms.k.value = Math.min(1, t * 6); if (t >= 1) { k.st = 'on'; U.kB.value.y = L + 1; } }
      else if (k.st === 'off') { const t = clamp((k.t - k.off) / k.T, 0, 1), e = t * t * .55 + t * .45; U.kB.value.y = L * (1 - e) - .001; k.sh.material.uniforms.k.value = 1 - e; if (t >= .72) { const f = (k.t - k.off - k.T * .72) / .62, q = Math.max(0, f); k.mesh.matrix.copy(k.M); const M = new THREE.Matrix4().makeRotationAxis(k.u, q * q * .9).multiply(new THREE.Matrix4().makeRotationAxis(k.n, q * q * -.5)), c = k.c.clone().addScaledVector(k.n, k.z); k.mesh.matrix.premultiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)).premultiply(M).premultiply(new THREE.Matrix4().makeTranslation(c.x + k.n.x * q * .55, c.y + k.n.y * q * .55 + .12 * q - 1.5 * q * q, c.z + k.n.z * q * .55)); k.mesh.matrixWorldNeedsUpdate = true; U.kF.value = clamp(1.7 - q * 1.7, 0, 1); if (f >= 1) this.drop(k); } }
    }
  }
}
