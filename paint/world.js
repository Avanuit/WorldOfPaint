import { Floor } from './floor.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { patch, makeEnv } from './material.js';
import { Surface } from './spray.js';
import { SCENES } from './scenes.js';
import { Atlas } from './atlas.js';
import * as life from './life.js';

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree; THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree; THREE.Mesh.prototype.raycast = acceleratedRaycast;
const BASE = new URL('./assets/', import.meta.url).href, SOFT = /hoja|hierba|malla|JoinedDecals|charco|linea|pinta|calco|foll|monte|^rio/, THIN = /Cable|ropa|bandera|cortina/;   // SOFT no se pinta; THIN se pinta pero no frena el paso
const METRO = { CableTexturePack: 'CablesTexturePack', CartelInformativoV1: 'CartelInformativo', CartelInformativoV2: 'CartelInformativo', CartelInformativoV3: 'CartelInformativo', CartelSalida_Izquierda: 'CartelSalida', EscaleraV1: 'Escalera', EscaleraV2: 'Escalera', EscaleraV3: 'Escalera' };

// las mallas llegan cuantizadas: se pasan a float antes de aplicar su matriz
const flat = g => { for (const k in g.attributes) { const a = g.attributes[k], n = a.itemSize, o = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) o[i * n + j] = a.getComponent(i, j); g.setAttribute(k, new THREE.BufferAttribute(o, n)); } };

export class World {
  constructor(renderer, { maxTex = 16384, ppm = 640 } = {}) { this.r = renderer; this.maxTex = Math.min(maxTex, renderer.capabilities.maxTextureSize); this.ppm = ppm; this.tl = new THREE.TextureLoader(); this.gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); }
  tex(url, srgb, onp) { return new Promise((ok, no) => this.tl.load(BASE + url + (url.includes('?') ? '' : '?v=8'), t => { t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; this.trash.push(t); onp?.(); ok(t); }, undefined, () => no(new Error('No se pudo cargar ' + url)))); }

  async load(id, progress = () => {}) {
    this.dispose(); this.trash = []; const cfg = SCENES[id], scene = new THREE.Scene(), env = makeEnv(); this.id = id; this.cfg = cfg; this.env = env; this.scene = scene; this.tick = [];
    env.uBL.value.set(...cfg.bl).normalize().multiplyScalar(Math.hypot(...cfg.bl)); env.uOcc.value = cfg.occ; env.uFill.value = cfg.fill || 0; env.uSpec.value = cfg.spec; if (cfg.box) { env.uBMin.value.set(...cfg.box[0]); env.uBMax.value.set(...cfg.box[1]); env.uBPos.value.set(...cfg.env); }
    this.atlas = new Atlas(this.r, this.maxTex < 8192 ? { tile: 128, max: 4096 } : {}); Object.assign(env, this.atlas.uniforms); this.px = null;
    // avance real: los bytes del modelo pesan un 70 %; el resto, texturas
    let done = 0, total = 3, by = 0, top = 0; const tell = () => progress(top = Math.max(top, .7 * by + .03 * Math.min(done, 3) + (total > 3 ? .19 * Math.max(0, done - 3) / (total - 3) : 0))), step = () => { done++; tell(); }, down = e => { by = Math.min(1, e.loaded / (e.lengthComputable ? e.total : 11e6)); tell(); }, metro = id === 'metro', q = '?v=8';
    const [info, gltf, lm] = await Promise.all([fetch(BASE + id + '.json' + q).then(r => r.json()).then(x => (step(), x)), this.gl.loadAsync(BASE + id + '.glb' + q, down).then(x => (by = 1, step(), x)), this.tex(id + '_lm.webp' + q, true, step)]);
    lm.channel = 1; lm.wrapS = lm.wrapT = THREE.ClampToEdgeWrapping; const man = metro ? await fetch(BASE + 'metro/textures.json').then(r => r.json()) : null;
    this.surfaces = cfg.surfaces.map(s => new Surface({ ...s, ppm: Math.min(this.ppm, s.ppm || 1e4) }, this.maxTex)); const cache = new Map(), get = (u, s) => { if (!cache.has(u)) { total++; cache.set(u, this.tex(u, s, step)); } return cache.get(u); };
    this.surfaces.forEach(s => { s.field = { value: null }; }); this.solid = []; this.hard = []; const seen = new Set(), jobs = [], meshes = []; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse(o => o.isMesh && meshes.push(o));
    if (cfg.plus) { const [i2, g2] = await Promise.all([fetch(BASE + cfg.plus + '.json' + q).then(r => r.json()), this.gl.loadAsync(BASE + cfg.plus + '.glb' + q)]); g2.scene.updateMatrixWorld(true); g2.scene.traverse(o => { if (o.isMesh) { o.userData.own = i2; meshes.push(o); } }); }   // piezas añadidas con su propia luz por vértice
    const base0 = info, metro0 = metro;
    for (const o of meshes) {
      const info = o.userData.own || base0, metro = metro0 && !o.userData.own;
      const name = o.material.name, base = name.replace(/\.\d+$/, '').replace(/__g$/, ''), glass = /__g(\.\d+)?$/.test(name) || (id === 'casa' && base === 'vidrio' && !metro), vb = o.geometry.attributes._bake, g = o.geometry; flat(g); g.applyMatrix4(o.matrixWorld); if (vb) { g.setAttribute('bake', vb); g.deleteAttribute('_bake'); } if (!/^pinta/.test(base)) g.deleteAttribute('uv2'); if (vb) g.deleteAttribute('uv1');
      jobs.push((async () => {
        const mk = async () => {
          const m = new THREE.MeshStandardMaterial(); let normal = 1;
          if (metro) {
            const p = METRO[base] || base.replace(/ /g, '_'), t = man[p] || {}; if (t.c) m.map = await get(`metro/${p}_c.webp`, true); if (t.n) m.normalMap = await get(`metro/${p}_n.webp`); if (t.r) { m.roughnessMap = await get(`metro/${p}_r.webp`); m.roughness = 1; if (t.m) { m.metalnessMap = m.roughnessMap; m.metalness = 1; } } else m.roughness = .7;
            if (t.e) { m.emissiveMap = await get(`metro/${p}_e.webp`, true); m.emissive.set(base === 'FluorescenteLuz' ? '#fff4d8' : base === 'CabezaTren' ? '#fff' : '#ffd9a0'); m.emissiveIntensity = base === 'FluorescenteLuz' ? 9 : base.startsWith('LuzTunel') ? 5 : base === 'CabezaTren' ? .6 : 1.4; }
            if (t.a) { m.transparent = base !== 'TechoTren'; if (base === 'JoinedDecals') { m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; } else if (base !== 'Ads') m.alphaTest = .02; } if (base === 'Black') m.color.set(0); if (base === 'TechoEscalera' || base === 'Techos Modulares') m.side = THREE.DoubleSide;
          } else {
            const i = info.mats[base] || { col: [.5, .5, .5], rough: .8 }; m.roughness = i.rough; m.metalness = i.metal || 0; if (i.col) m.color.setRGB(...i.col);
            if (i.wall) {   // graffiti que ya estaba: calca con el relieve de su pared
              const own = i.tex === 'pinta' || i.tex === 'colibri', on = async k => { const t = (await get(`tex/${i.wall}_${k}.webp`)).clone(); t.channel = 2; t.needsUpdate = true; this.trash.push(t); return t; }; m.map = await get(own ? `tex/${i.tex}.webp` : `tex/${i.tex}_c.webp`, true); m.normalMap = await on('n'); m.roughnessMap = await on('r'); m.roughness = own ? .85 : .95; m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; normal = own ? .75 : .8;
            } else if (i.tex === 'cartel') { m.map = await get('tex/cartel.webp', true); if (i.neon) { m.emissiveMap = m.map; m.emissive.set('#fff'); m.emissiveIntensity = 2.7; m.color.setScalar(.12); this.tick.push(t => { m.emissiveIntensity = 2.7 * (Math.sin(t * 1.3) > -.96 || Math.sin(t * 61) > 0 ? 1 : .35); }); } }
            else if (i.tex === 'ads') { m.map = await get('metro/Ads_c.webp', true); if (i.neon) { m.emissiveMap = m.map; m.emissive.set('#fff'); m.emissiveIntensity = 1.25; m.color.setScalar(.12); } }   // anuncios de los calcos del metro
            else if (i.tex === 'pinta') { m.map = await get('tex/pinta.webp', true); m.transparent = true; m.depthWrite = false; m.alphaTest = .04; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; }   // pegatinas y firmas sobre objetos
            else if (i.tex === 'follaje') { m.map = await get('tex/follaje.webp', true); m.alphaTest = .42; }   // ramas y hojas recortadas
            else if (i.tex) { m.map = await get(`tex/${i.tex}_c.webp`, true); m.normalMap = await get(`tex/${i.tex}_n.webp`); if (i.metal < .1) { m.roughnessMap = await get(`tex/${i.tex}_r.webp`); m.roughness = 1; } }
            if (i.emit) { m.emissive.setRGB(...(i.ecol || i.col)); m.emissiveIntensity = i.emit; m.color.set(0); } if (i.tex === 'facade') { m.emissiveMap = await get('tex/facade_e.webp', true); m.emissive.set('#fff'); m.emissiveIntensity = id === 'valla' ? 1.5 : 0; normal = .4; m.roughness = .5; }
            if (/^fac/.test(i.tex || '') && i.tex !== 'facade') { normal = .8; if (id === 'valla') { m.emissiveMap = await get(`tex/${i.tex}_e.webp`, true); m.emissive.set('#fff'); m.emissiveIntensity = base === 'facb' ? 1.1 : 1.9; } }
            if (/hoja|hierba|cortina|papel|malla|panel_x|ropa|bandera|toldo|techo|teja|foll|vidrio|lona/.test(base)) m.side = THREE.DoubleSide; if (base === 'exterior') m.fog = false; if (base === 'vidrio' && id === 'casa') { m.transparent = true; m.opacity = .32; m.side = THREE.DoubleSide; }
            if (base === 'baliza') this.tick.push(t => { m.emissiveIntensity = i.emit * (Math.sin(t * 2.4) > .2 ? 1 : .06); });
          }
          m.normalScale.set(normal, -normal); if (!vb) { m.lightMap = lm; m.lightMapIntensity = info.M * Math.PI * (cfg.lift?.[base] || 1); } if (cfg.lift?.[base]) { m.metalness *= .55; m.color.setScalar(1.25); } return m;
        };
        const decal = base === 'JoinedDecals' || /^pinta/.test(base);
        const surf = decal ? this.surfaces : this.surfaces.filter(s => (cfg.surfaces.find(c => c.id === s.id).on).includes(base));
        // una malla puede contener varias paredes: se parte por muro según la cara
        const parts = glass ? this.panes(g, surf) : decal || surf.length > 1 ? this.split(g, surf, decal ? [.8, .3] : null) : [[g, surf[0] || null]];
        for (const [geo, s] of parts) {
          const m = await mk(); if (!glass && metro && m.transparent && base !== 'JoinedDecals') m.transparent = false; patch(m, env, { glass, baked: vb ? 'vertex' : 'map', vm: info.M, surface: s, atlas: this.atlas, field: metro && s?.field, lift: metro && !o.userData.own, decal, macro: metro || !/pared|asfalto|grava|hormigon|ladrillo|suelo|techo|bloque|tapia|fachada_casa|acera|calle|pista|persiana|cont/.test(base) ? 0 : .5, wind: /hoja|hierba|foll/.test(base) ? 'leaf' : /ropa|bandera|cortina/.test(base) ? 'cloth' : '', wear: /^pinta/.test(base) ? (/linea|pista|zona/.test(base) ? 1 : .55) : 0, boxed: !!cfg.box && !o.userData.own && !/Tunel|Vias/.test(base) });
          const mesh = new THREE.Mesh(geo, m); mesh.name = base; mesh.matrixAutoUpdate = false; mesh.userData.surface = s; mesh.userData.glass = glass; if (base === 'calco') mesh.renderOrder = 6; if (decal) mesh.renderOrder = metro ? 2 : /pista/.test(base) ? 1 : /zona/.test(base) ? 2 : /linea/.test(base) ? 3 : /gris|beige/.test(base) ? 4 : 5; scene.add(mesh); if (!SOFT.test(base)) { if (geo.index) { if (seen.has(geo.index.array)) geo.setIndex(geo.index.clone()); seen.add(geo.index.array); } geo.computeBoundsTree(); this.solid.push(mesh); if (!THIN.test(base)) this.hard.push(mesh); }
        }
      })());
    }
    await Promise.all(jobs); this.floor = cfg.grid ? new Floor(this.hard, cfg.walk, cfg.grid) : null; this.info = info; this.lm = lm; if (metro) this.field(lm); if (cfg.bg) scene.background = new THREE.Color(cfg.bg); if (cfg.fog) scene.fog = new THREE.Fog(...cfg.fog); if (cfg.sky) this.sky(cfg.sky, info.sun); if (cfg.shafts) this.shafts(info); (cfg.dust || []).forEach(b => this.dust(b)); this.life(info); this.info = info; await this.warm(); this.capture(); progress(1); return this;
  }
  // el mapa de luz, legible desde aquí (lo piden los cartones y la pintura sobre piezas negras)
  pixels() { if (this.px || !this.lm?.image) return; const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(this.lm.image, 0, 0, N, N); this.px = x.getImageData(0, 0, N, N).data; }
  // luz horneada en un punto alcanzado por un rayo
  lum(q, out) {
    const N = 1024, lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, g = q.object.geometry, f = [q.face.a, q.face.b, q.face.c], T = this.tri ||= [0, 0, 0, 0].map(() => new THREE.Vector3()), b = T[3];
    f.forEach((v, n) => T[n].fromBufferAttribute(g.attributes.position, v)); if (!THREE.Triangle.getBarycoord(q.point, T[0], T[1], T[2], b)) return 0; const c = b.toArray();
    if (g.attributes.bake) { for (let n = 0; n < 3; n++) out[n] = f.reduce((t, v, e) => t + g.attributes.bake.getComponent(v, n) * c[e], 0) ** 2 * this.info.M * Math.PI; return out[0] + out[1] + out[2]; }
    const m = q.object.material; if (!m.lightMap || !this.px) return 0; const uv = g.attributes.uv1, at = n => f.reduce((t, v, e) => t + uv.getComponent(v, n) * c[e], 0), cl = v => Math.min(N - 1, Math.max(0, v * N | 0)), o = (cl(at(1)) * N + cl(at(0))) * 4; for (let n = 0; n < 3; n++) out[n] = lin(this.px[o + n]) * m.lightMapIntensity; return out[0] + out[1] + out[2];
  }
  // lo mismo para una baldosa del atlas: la zona más clara de esa cara
  light(t, s) {
    if (!this.px || this.id !== 'metro') return 0; const c = this.atlas.center(t), r = this.lray ||= new THREE.Raycaster(), back = s.n.clone().negate(), out = [0, 0, 0]; r.firstHitOnly = true; r.far = .5; let best = 0; c.addScaledVector(s.n, -c.clone().sub(s.o).dot(s.n));
    for (const [x, y] of [[0, 0], [-.18, -.15], [.18, -.13], [-.15, .18], [.15, .15], [0, .21], [0, -.21]]) { r.set(c.clone().addScaledVector(s.u, x).addScaledVector(s.v, y).addScaledVector(s.n, .25), back); const q = r.intersectObjects(this.solid, false)[0]; if (q) best = Math.max(best, this.lum(q, out)); } return best / 3;
  }
  // luz que llega a cada zona del muro (celdas de 30 cm), leída del horneado: la usa la pintura sobre piezas negras
  field(lm) {
    this.pixels(); const ray = new THREE.Raycaster(); ray.firstHitOnly = true;
    for (const s of this.surfaces) {
      const w = Math.ceil(s.w / .3), h = Math.ceil(s.h / .3), F = new Float32Array(w * h * 4), back = s.n.clone().negate(), on = this.solid.filter(m => m.userData.surface === s && m.material.lightMap); let known = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const k = (y * w + x) * 4, r = [0, 0, 0]; let best = 0; for (const [i, j] of [[.5, .5], [.15, .3], [.85, .2], [.25, .8], [.8, .75], [.5, .1]]) { ray.set(s.toWorld((x + i) / w * s.w * s.ppm, (y + j) / h * s.h * s.ppm, .8), back); const q = ray.intersectObjects(on, false)[0]; if (!q) continue; const sum = this.lum(q, r); if (sum > best) { best = sum; F.set(r, k); } }
        if (best > 0) known.push([x, y, k]);
      }
      if (!known.length) known = [[0, 0, 0]]; const has = new Set(known.map(q => q[2])); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * w + x) * 4; if (!has.has(k)) { let d = 1e9, n = 0; for (const [a, c, e] of known) { const t = (a - x) ** 2 + (c - y) ** 2; if (t < d) { d = t; n = e; } } F.copyWithin(k, n, n + 3); } }
      const H = new Uint16Array(F.length); for (let i = 0; i < F.length; i++) H[i] = THREE.DataUtils.toHalfFloat(F[i]); const t = new THREE.DataTexture(H, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; this.trash.push(t); s.field.value = t;
    }
  }
  // cristales: hojas sueltas agrupadas por zonas, para que se dibujen de lejos a cerca y lo pintado en uno tape al de detrás
  panes(g, surfs, R = 4) {
    this.pv ||= new THREE.Vector3();
    const p = g.attributes.position, ix = g.index.array, up = new Map(), key = i => Math.round(p.getX(i) * 1e3) + ',' + Math.round(p.getY(i) * 1e3) + ',' + Math.round(p.getZ(i) * 1e3), find = k => { let r = k; while (up.get(r) !== r) r = up.get(r); while (up.get(k) !== r) { const n = up.get(k); up.set(k, r); k = n; } return r; }, V = [], bx = new Map(), out = new Map();
    for (let i = 0; i < ix.length; i++) { const k = V[i] = key(ix[i]); if (!up.has(k)) up.set(k, k); } for (let i = 0; i < ix.length; i += 3) { up.set(find(V[i + 1]), find(V[i])); up.set(find(V[i + 2]), find(V[i])); }
    for (let i = 0; i < ix.length; i++) { const r = V[i] = find(V[i]), b = bx.get(r) || bx.set(r, new THREE.Box3()).get(r); b.expandByPoint(this.pv.fromBufferAttribute(p, ix[i])); }
    for (let i = 0; i < ix.length; i += 3) { const c = bx.get(V[i]).getCenter(this.pv), k = Math.round(c.x / (R * .6)) + ',' + Math.round(c.y / R) + ',' + Math.round(c.z / R); (out.get(k) || out.set(k, []).get(k)).push(ix[i], ix[i + 1], ix[i + 2]); }
    return [...out.values()].map(l => { const at = new Map(), I = l.map(v => at.get(v) ?? (at.set(v, at.size), at.size - 1)), src = [...at.keys()], q = new THREE.BufferGeometry(); for (const n in g.attributes) { const a = g.attributes[n], z = a.itemSize, o = new Float32Array(src.length * z); src.forEach((v, i) => { for (let j = 0; j < z; j++) o[i * z + j] = a.getComponent(v, j); }); q.setAttribute(n, new THREE.BufferAttribute(o, z)); } q.setIndex(I); q.computeBoundingBox(); const s = surfs.find(s => { const c = q.boundingBox.getCenter(new THREE.Vector3()).sub(s.o), x = c.dot(s.u), y = c.dot(s.v); return Math.abs(c.dot(s.n)) < s.depth && x > -2 && y > -1 && x < s.w + 2 && y < s.h + 1; }); return [q, s || null]; });
  }
  split(g, surfs, o) {
    const p = g.attributes.position, ix = g.index, out = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3(); for (let i = 0; i < ix.count; i += 3) {
      const I = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; a.fromBufferAttribute(p, I[0]); b.fromBufferAttribute(p, I[1]); c.fromBufferAttribute(p, I[2]); n.subVectors(b, a).cross(m.subVectors(c, a)).normalize(); m.copy(a).add(b).add(c).divideScalar(3);
      const near = (s, d, k) => { const r = m.clone().sub(s.o), x = r.dot(s.u), y = r.dot(s.v); return n.dot(s.n) > d && Math.abs(r.dot(s.n)) < k && (!o || (x > -.2 && x < s.w + .2 && y > -.2 && y < s.h + .2)); };
      // en un rincón gana el muro al que mira la cara
      const s = (o ? surfs.filter(s => near(s, ...o)).sort((p, q) => n.dot(q.n) - n.dot(p.n))[0] : surfs.find(s => near(s, .8, s.depth)) || surfs.find(s => near(s, -.1, s.depth) && m.clone().sub(s.o).dot(s.u) > .15 && m.clone().sub(s.o).dot(s.u) < s.w - .15)) || null; if (!out.has(s)) out.set(s, []); out.get(s).push(...I);
    }
    return [...out].map(([s, idx]) => { const q = g.clone(); q.setIndex(idx); return [q, s]; });
  }
  sky(k, sun) {
    const u = { a: { value: new THREE.Color(k.top) }, b: { value: new THREE.Color(k.mid) }, c: { value: new THREE.Color(k.low) }, g: { value: new THREE.Color(k.glow) }, s: { value: new THREE.Vector3(...(sun || [.4, .05, -1])).normalize() }, st: { value: k.stars }, cl: { value: k.clouds }, k: { value: k.k }, mo: { value: new THREE.Vector3(...(k.moon || [0, -1, 0])).normalize() } };
    const m = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 a,b,c,g,s,mo;uniform float st,cl,k;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float f5(vec2 p){float r=0.,w=.5;for(int i=0;i<6;i++){r+=w*n(p);p=p*2.07+3.1;w*=.5;}return r;}
        void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 col=mix(c,b,smoothstep(0.,.22,y));col=mix(col,a,smoothstep(.12,.75,y));float sd=max(dot(v,s),0.);col+=g*(pow(sd,6.)*.22+pow(sd,60.)*.5)*(st>.5?.6:1.);if(st<.5)col+=g*smoothstep(.9994,.9997,sd)*60.;
          vec2 p=v.xz/(y+.12)*1.1;float q=smoothstep(.48,.82,f5(p+f5(p*1.7)*.6));q*=smoothstep(.02,.2,y)*cl;col=mix(col,st>.5?mix(b*1.3,g*.35,pow(1.-y,4.)):mix(vec3(.72,.77,.85),vec3(1.12,1.04,.95),smoothstep(.4,.9,f5(p*1.3+s.xz*.25))),q);
          if(st>.5){vec2 g2=vec2(atan(v.z,v.x)*170.,v.y*270.);float t=h(floor(g2));float md=dot(v,mo);vec3 mq=v-mo*md;float mr=length(mq)/.034;col+=vec3(1.,.93,.8)*(smoothstep(1.,.93,mr)*(1.5-.55*n(mq.xy*70.+4.)-.3*n(mq.xy*160.))*(1.-.6*q)+.16*exp(-mr*.42))*step(0.,md);col+=step(.9972,t)*smoothstep(.34,.05,length(fract(g2)-.5))*smoothstep(.15,.5,y)*(1.-q)*1.4;}gl_FragColor=vec4(col*k,1.);}` })); m.renderOrder = -1; m.frustumCulled = false; this.scene.add(m);
  }
  shafts(info) {   // haces de sol: láminas aditivas dentro de cada hueco
    const s = new THREE.Vector3(...info.sun).negate(), mat = this.shaftMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'attribute vec3 k;varying vec3 q;varying vec3 w;varying float e;void main(){q=k;w=position;vec4 v=modelViewMatrix*vec4(position,1.);e=-v.z;gl_Position=projectionMatrix*v;}', fragmentShader: 'varying vec3 q;varying vec3 w;varying float e;uniform float t;float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float r=0.;for(int k=0;k<8;k++){vec3 o=vec3(k&1,(k>>1)&1,(k>>2)&1);vec3 m=mix(1.-f,f,o);r+=h(i+o)*m.x*m.y*m.z;}return r;}void main(){float a=smoothstep(0.,.12,q.y)*smoothstep(1.,.88,q.y)*pow(max(1.-q.x,0.),1.4)*smoothstep(0.,.03,q.x)*(.45+.8*n(w*2.2+vec3(t*.06,-t*.03,0.)))*smoothstep(.7,3.2,e);gl_FragColor=vec4(vec3(1.,.78,.5)*a*q.z,1.);}' });
    const P = [], K = [], add = (a, b, L, str) => { const c = a.clone().addScaledVector(s, L), d = b.clone().addScaledVector(s, L), v = [[a, 0, 0], [b, 0, 1], [d, 1, 1], [a, 0, 0], [d, 1, 1], [c, 1, 0]]; v.forEach(([p, x, y]) => { P.push(p.x, p.y, p.z); K.push(x, y, str); }); };
    for (const [o, u, v, n, L, k] of info.beams) { const O = new THREE.Vector3(...o), U = new THREE.Vector3(...u), W = new THREE.Vector3(...v); for (let i = 0; i < n; i++) { const a = O.clone().addScaledVector(U, (i + .5) / n); add(a, a.clone().add(W), L, k * 12 / n); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('k', new THREE.Float32BufferAttribute(K, 3)); const m = new THREE.Mesh(g, mat); m.renderOrder = 5; m.raycast = () => {}; this.scene.add(m); this.beam = m; this.tick.push(t => { mat.uniforms.t.value = t; });
  }
  dust(box) {
    const n = 420, p = new Float32Array(n * 3), [a, b] = box; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = a[k] + Math.random() * (b[k] - a[k]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const u = { t: { value: 0 } };
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u, vertexShader: 'uniform float t;varying float a;void main(){vec3 p=position;p+=vec3(sin(t*.11+p.y*5.),sin(t*.07+p.x*7.),cos(t*.09+p.z*6.))*.22;vec4 v=modelViewMatrix*vec4(p,1.);a=.35+.65*fract(p.x*13.+p.z*7.);gl_PointSize=clamp(7./-v.z,1.,6.);gl_Position=projectionMatrix*v;}', fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.,.86,.66)*smoothstep(.5,.1,d)*a*.28,1.);}' })); m.frustumCulled = false; m.raycast = () => {}; this.scene.add(m); this.tick.push(t => { u.t.value = t; });
  }
  life(info) { const L = this.cfg.life || {}, s = this.scene; this.tick.push(t => { this.env.uT.value = t; }); if (L.birds) this.tick.push(life.birds(s, L.birds)); if (L.cars) this.tick.push(life.cars(s, L.cars)); if (L.ball) this.tick.push(life.ball(s, this.hard, L.ball, v => this.onbounce?.(v))); if (info.points) this.tick.push(life.lights(s, info.points)); if (info.traffic) this.tick.push(life.traffic(s, info.traffic)); }
  // los materiales se compilan en paralelo, ya con un entorno provisional, antes de dibujar nada
  async warm() {
    const r = this.r, pm = new THREE.PMREMGenerator(r), s = new THREE.Scene(), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), was = r.getRenderTarget(); s.background = new THREE.Color('#445'); this.envRT = pm.fromScene(s); this.scene.environment = this.envRT.texture;
    r.setRenderTarget(rt); const done = r.compileAsync(this.scene, new THREE.PerspectiveCamera()); r.setRenderTarget(was); await Promise.race([done, new Promise(k => setTimeout(k, 20000))]); pm.dispose(); rt.dispose();
  }
  // el entorno reflejado es el propio escenario, fotografiado desde donde se pinta
  capture() {
    const r = this.r, rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cc = new THREE.CubeCamera(.05, 500, rt), pm = new THREE.PMREMGenerator(r); cc.position.set(...this.cfg.env); const beam = this.beam?.visible; if (this.beam) this.beam.visible = false;
    for (let i = 0; i < 2; i++) { cc.update(r, this.scene); const e = pm.fromCubemap(rt.texture); this.envRT?.dispose(); this.envRT = e; this.scene.environment = e.texture; } if (this.beam) this.beam.visible = beam;
    // la mano y las herramientas reciben la misma luz, pero menos teñida: el ojo compensa el color de lo que tiene cerca, y un guante negro bajo cielo azul se ve negro
    const bx = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: rt.texture } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform samplerCube t;varying vec3 d;void main(){vec3 c=min(textureCube(t,d).rgb,vec3(60.));float l=dot(c,vec3(.3,.59,.11));gl_FragColor=vec4(mix(vec3(l),c,.1),1.);}' })), hs = new THREE.Scene(); hs.add(bx);
    this.envH?.dispose(); this.envH = pm.fromScene(hs); bx.geometry.dispose(); bx.material.dispose(); pm.dispose(); rt.dispose();
  }
  update(t, cam) { this.tick.forEach(f => f(t, cam)); }
  dispose() { if (!this.scene) return; this.scene.traverse(o => { if (o.isMesh || o.isPoints) { o.geometry.disposeBoundsTree?.(); o.geometry.dispose(); o.material.dispose(); } }); this.trash.forEach(t => t.dispose()); this.surfaces.forEach(s => s.dispose()); this.atlas?.dispose(); this.envRT?.dispose(); this.envH?.dispose(); this.envRT = this.envH = null; this.beam = null; this.scene = null; }
}
