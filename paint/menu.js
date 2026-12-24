// Menú principal: la pantalla es un muro de verdad y el cursor es la lata. Por donde pasa aparece la pared pintada.
// Va aparte del motor 3D: abre con una foto y un lienzo propio muy ligero, y el escenario no se carga hasta elegirlo.
import { SCENES, INK } from './scenes.js';

const $ = s => document.querySelector(s), IMG = 'paint/assets/menu/', V = '?v=1', calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
// punto de la foto que no se puede recortar y zona donde está la pieza (en la foto, de 0 a 1)
const MAPS = {
  metro: { at: [.44, .42], box: [.26, .33, .73, .62] },
  valla: { at: [.5, .42], box: [.1, .3, .9, .66] },
  mural: { at: [.53, .5], box: [.27, .38, .8, .66], solo: true },
  casa: { at: [.47, .5], box: [.3, .36, .7, .72] },
}, IDS = Object.keys(MAPS);
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), ease = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;

const VS = 'attribute vec2 a;varying vec2 p;void main(){p=vec2(a.x,1.-a.y);gl_Position=vec4(a*2.-1.,0.,1.);}';
const FS = `precision highp float;varying vec2 p;uniform sampler2D A,B,C,M,N;uniform vec4 ca,cc;uniform vec3 ink,inkN;uniform float k,gone,asp,dpr;
const vec3 L=vec3(.3,.59,.11);
// barrido de lado a lado con boquilla gorda, en cuatro pasadas
float sweep(vec2 q,float g){float d=0.;for(int i=0;i<4;i++){float f=float(i),t=clamp(k*3.5-f*.82,0.,1.)*1.24-.12,x=mod(f,2.)<.5?q.x:1.-q.x,l=length(vec2(max(x-t,0.)*asp,q.y-(f+.5)*.25+.018*sin(q.x*8.+f*2.3)));if(t>-.11)d=max(d,1.-smoothstep(.08,.2+g,l));}return d;}
void main(){
  vec4 n=texture2D(N,gl_FragCoord.xy/256./dpr);vec3 a=texture2D(A,ca.xy+p*ca.zw).rgb,b=texture2D(B,ca.xy+p*ca.zw).rgb,m=texture2D(M,p).rgb;float l=dot(a,L);
  vec3 wet=ink*clamp(.16+1.2*l,0.,1.12);float piece=smoothstep(.05,.13,dot(abs(a-b),vec3(.34)));
  float fog=smoothstep(n.g,n.g+.22,m.g*1.1),cov=smoothstep(n.r*.8,n.r*.8+.2,m.r),fill=smoothstep(n.r*.8,n.r*.8+.2,m.b);
  vec3 col=mix(a,wet,fog*.55);col=mix(col,mix(mix(a,wet,.9*fill),b,piece),cov);float al=1.;
  if(k>0.){float s=sweep(p,.0),h=sweep(p,.13),c2=smoothstep(n.b*.8,n.b*.8+.2,s),f2=smoothstep(n.a,n.a+.22,h*1.1);vec3 c=texture2D(C,cc.xy+p*cc.zw).rgb;col=mix(col,inkN*clamp(.3+l,0.,1.1),f2*.85);col=mix(col,c,c2*(1.-gone));al=1.-c2*gone;}
  gl_FragColor=vec4(col*al,al);}`;
const PV = 'attribute vec4 s;attribute vec2 f;varying vec3 w;uniform vec2 r;void main(){w=vec3(f,s.w);gl_Position=vec4(s.x/r.x*2.-1.,s.y/r.y*2.-1.,0.,1.);gl_PointSize=s.z*2.;}';
const PF = 'precision mediump float;varying vec3 w;void main(){float d=length(gl_PointCoord-.5)*2.,c=(1.-smoothstep(.12,.62,d))*w.x;gl_FragColor=vec4(c,exp(-d*d*3.4)*(1.-smoothstep(.8,1.,d))*w.y,c*w.z,1.);}';

class Wall {
  constructor(cv) {
    this.cv = cv; const g = this.g = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' }); if (!g) throw new Error('sin WebGL');
    const pr = (v, f) => { const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(o)); g.attachShader(p, o); } g.linkProgram(p); return p; };
    this.pm = pr(VS, FS); this.pp = pr(PV, PF); this.u = {}; for (const n of ['A', 'B', 'C', 'M', 'N', 'ca', 'cc', 'ink', 'inkN', 'k', 'gone', 'asp', 'dpr']) this.u[n] = g.getUniformLocation(this.pm, n); this.ur = g.getUniformLocation(this.pp, 'r');
    this.quad = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, this.quad); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW); this.dots = g.createBuffer();
    const n = new Uint8Array(262144); for (let i = 0; i < n.length; i += 65536) crypto.getRandomValues(n.subarray(i, i + 65536)); this.N = this.tex(); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 256, 256, 0, g.RGBA, g.UNSIGNED_BYTE, n); for (const w of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, w, g.REPEAT);
    this.M = this.tex(); this.fb = g.createFramebuffer(); this.k = 0; this.gone = 0; this.q = []; this.drips = []; this.cur = this.next = null; this.size();
  }
  tex() { const g = this.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); for (const [a, b] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, b); return t; }
  image(im) { const g = this.g, t = this.tex(); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, im); return { t, r: im.width / im.height }; }
  size() { const d = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(innerWidth * d), h = Math.round(innerHeight * d), g = this.g; if (this.cv.width === w && this.cv.height === h && this.W) return; this.cv.width = w; this.cv.height = h; this.d = d; this.W = innerWidth; this.H = innerHeight; this.mw = Math.round(this.W / 1.5); this.mh = Math.round(this.H / 1.5); g.bindTexture(g.TEXTURE_2D, this.M); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, this.mw, this.mh, 0, g.RGBA, g.UNSIGNED_BYTE, null); g.bindFramebuffer(g.FRAMEBUFFER, this.fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.M, 0); this.wipe(); }
  wipe() { const g = this.g; g.bindFramebuffer(g.FRAMEBUFFER, this.fb); g.clearColor(0, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT); this.q = []; this.drips = []; }
  // recorte de la foto para llenar la pantalla; con el teléfono de pie ocupa solo la parte de arriba
  cover(m) { const top = this.W <= 820 && this.W < this.H ? .64 : 1, s = this.W / this.H / top, r = m.a.r, [x, y] = MAPS[m.id].at, w = Math.min(1, s / r), h = Math.min(1, r / s), c = (a, b) => Math.min(1 - b, Math.max(0, a - b / 2)); return [c(x, w), c(y, h), w, h / top]; }
  // f: con relleno de color alrededor de la pieza o solo la pieza
  dab(x, y, r, a, b = a * .4, f = 1) { this.q.push(x / 1.5, y / 1.5, r / 1.5, f, a, b); }
  draw() {
    const g = this.g, u = this.u, n = this.q.length / 6;
    if (n) { g.bindFramebuffer(g.FRAMEBUFFER, this.fb); g.viewport(0, 0, this.mw, this.mh); g.useProgram(this.pp); g.uniform2f(this.ur, this.mw, this.mh); g.bindBuffer(g.ARRAY_BUFFER, this.dots); g.bufferData(g.ARRAY_BUFFER, new Float32Array(this.q), g.STREAM_DRAW); for (const [k, c, o] of [['s', 4, 0], ['f', 2, 16]]) { const l = g.getAttribLocation(this.pp, k); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, c, g.FLOAT, false, 24, o); } g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_COLOR); g.drawArrays(g.POINTS, 0, n); g.disable(g.BLEND); g.disableVertexAttribArray(1); this.q = []; }
    const c = this.cur, t = this.next || c; if (!c) return; g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, this.cv.width, this.cv.height); g.useProgram(this.pm); [c.a.t, (c.b || c.a).t, t.a.t, this.M, this.N].forEach((x, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, x); }); ['A', 'B', 'C', 'M', 'N'].forEach((k, i) => g.uniform1i(u[k], i)); g.activeTexture(g.TEXTURE0);
    g.uniform4f(u.ca, ...this.cover(c)); g.uniform4f(u.cc, ...this.cover(t)); g.uniform3f(u.ink, ...rgb(INK[c.id])); g.uniform3f(u.inkN, ...rgb(INK[t.id])); g.uniform1f(u.k, this.k); g.uniform1f(u.gone, this.gone); g.uniform1f(u.asp, this.W / this.H); g.uniform1f(u.dpr, this.d);
    g.bindBuffer(g.ARRAY_BUFFER, this.quad); const l = g.getAttribLocation(this.pm, 'a'); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }
  end() { this.g.getExtension('WEBGL_lose_context')?.loseContext(); this.cv.remove(); }
}

// ── Estado ────────────────────────────────────────────────────────────────
const el = $('#menu'), pic = $('#m-pic'), btn = $('#start'), cans = $('#m-cans'), hint = $('#m-hint'), prefs = () => { try { return JSON.parse(localStorage.getItem('wop:prefs') || '{}'); } catch { return {}; } };
let id = SCENES[prefs().scene] ? prefs().scene : 'metro', wall = null, raf = 0, auto = null, sweeping = null, last = null, heat = 0, busy = false, gone = false, engine = null, touched = false; const pics = {};
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => i.decode().then(() => ok(i), () => ok(i)); i.onerror = no; i.src = src; });
// foto limpia y foto pintada de cada mapa; la pintada llega después
const get = k => pics[k] ||= (async () => { const m = { id: k, a: wall.image(await load(`${IMG}${k}-a.webp${V}`)) }; m.more = load(`${IMG}${k}-b.webp${V}`).then(i => { if (!gone) { m.b = wall.image(i); wake(); } }).catch(() => {}); return m; })();
const wake = () => { if (!raf && wall && !gone) raf = requestAnimationFrame(tick); };

let t0 = 0; function tick(now) {
  raf = 0; const dt = Math.min(.05, (now - t0) / 1000 || .016); t0 = now; let on = false;
  if (sweeping) { const s = sweeping, t = Math.min(1, (now - (s.t ||= now)) / s.ms); wall.k = Math.max(.0001, ease(t)); on = true; if (t >= 1) { sweeping = null; s.done(); if (gone) return; } }
  if (auto) { on = true; const a = auto; a.t += dt / a.s; const n = 9; for (let i = 0; i < n; i++) { const t = Math.min(1, a.t - dt / a.s * (1 - i / n)); if (t < 0) continue; const [x, y] = a.at(t); wall.dab(x, y, a.r, .42, .2, a.f); if (Math.random() < .012) drip(x, y + a.r * .25); } if (a.t >= 1) auto = null; }
  for (const d of wall.drips) { const s = d.v * dt; d.v *= 1 - dt * 1.1; d.l -= s; for (let y = 0; y < s; y += 1.5) wall.dab(d.x, d.y + y, d.r, .9, 0); d.y += s; } wall.drips = wall.drips.filter(d => d.l > 0 && d.v > 6);
  if (heat > 0) { heat -= dt; on = true; }
  wall.draw(); if (on || wall.drips.length || wall.q.length) wake();
}
const drip = (x, y) => { if (wall.drips.length < 14) wall.drips.push({ x, y, r: 3.5 + Math.random() * 3, v: 90 + Math.random() * 90, l: 40 + Math.random() * 130 }); };
// una pasada sola sobre la pieza, para que se entienda de qué va
function show(m) { if (!m.b || calm && !wall) return; const c = wall.cover(m), b = MAPS[m.id].box, X = v => (v - c[0]) / c[2] * wall.W, Y = v => (v - c[1]) / c[3] * wall.H, x0 = Math.max(-40, X(b[0])), x1 = Math.min(wall.W + 40, X(b[2])), y0 = Y(b[1]), y1 = Y(b[3]), r = Math.max(70, (y1 - y0) * .42), n = 3; auto = { t: 0, s: calm ? .01 : 1.5, r, f: MAPS[m.id].solo ? 0 : 1, at: t => { const q = t * n, i = Math.min(n - 1, Math.floor(q)), f = q - i, e = i % 2 ? 1 - f : f; return [x0 + (x1 - x0) * e, y0 + (y1 - y0) * ((i + .5) / n) + Math.sin(e * 7 + i) * r * .12]; } }; wake(); }

function text() {
  const s = SCENES[id]; document.documentElement.style.setProperty('--spot', INK[id]); $('#m-name').textContent = s.name; $('#m-note').textContent = s.note;
  for (const b of cans.children) { const on = b.dataset.s === id; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; }
}
async function choose(k, focus) {
  if (busy || gone || k === id) return; id = k; text(); if (focus) cans.querySelector(`[data-s=${k}]`).focus(); rattle(); prefetch();
  if (!wall) { pic.src = `${IMG}${k}-b.webp${V}`; return; }
  const b = cans.querySelector(`[data-s=${k}]`); b.classList.add('shake'); let m; try { m = await get(k); } catch { b.classList.remove('shake'); return; } b.classList.remove('shake'); if (id !== k || gone) return;
  const put = () => { wall.cur = m; wall.next = null; wall.k = 0; wall.wipe(); m.more.then(() => { if (id === k && !busy && !gone) show(m); }); }; auto = null; if (sweeping) { sweeping.done(); } if (calm) { put(); return wake(); }
  wall.next = m; sweeping = { ms: 900, done: put }; wake();
}
const rattle = () => import('./audio.js').then(({ sound }) => { const p = prefs(); sound.mute(!!p.mute); if (p.vol) sound.volume(p.vol); sound.start(); sound.shake(.55); }).catch(() => {});
// deja descargado el mapa elegido mientras se mira el menú; con datos limitados, no
let warmed = new Set(), pt = 0; function prefetch() { clearTimeout(pt); if (touch || navigator.connection?.saveData) return; pt = setTimeout(() => { if (warmed.has(id) || busy) return; warmed.add(id); for (const f of ['.glb', '_lm.webp']) { const l = document.createElement('link'); l.rel = 'prefetch'; l.as = f === '.glb' ? 'fetch' : 'image'; l.href = `paint/assets/${id}${f}?v=8`; document.head.append(l); } }, 1600); }

// ── Entrar ────────────────────────────────────────────────────────────────
const MODS = 'atlas audio camera can caps cards cardsdf colors cut floor hand lab life material phone post project spray stencil store tags ui world'.split(' ');
// el motor se descarga con el menú quieto y se pone en marcha al acercarse al botón, para no dar tirones mientras se pinta
function warmup() { if (navigator.connection?.saveData) return; let im = {}; try { im = JSON.parse($('script[type=importmap]').textContent).imports; } catch {} for (const u of [im.three, im['three-mesh-bvh'], im['three/addons/'] + 'loaders/GLTFLoader.js', im['three/addons/'] + 'libs/meshopt_decoder.module.js', 'paint/main.js?v=25', ...MODS.map(m => `paint/${m}.js${m === 'hand' ? '?v=2' : ''}`)]) if (u) { const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = u; document.head.append(l); } import('./audio.js').then(({ sound }) => sound.load()).catch(() => {}); }
const motor = () => engine ||= import('./main.js?v=25').then(m => { m.app.menu = hooks; return m; }, e => { engine = null; throw e; });
const say = (t, p = 0) => { $('#m-go').textContent = t; btn.style.setProperty('--p', p); };
async function start() { if (busy || gone) return; busy = true; el.classList.add('busy'); btn.setAttribute('aria-busy', 'true'); say('Preparando el muro', .02); try { (await motor()).play(id); } catch (e) { console.error(e); hooks.fail(); } }
const hooks = {
  get on() { return !gone; },
  progress(p) { say(`Preparando el muro ${Math.round(p * 100)} %`, p); },
  fail() { busy = false; el.classList.remove('busy'); btn.removeAttribute('aria-busy'); $('#m-note').textContent = 'No se pudo cargar el escenario. Revisa la conexión y vuelve a intentarlo.'; say('Reintentar'); },
  // el muro se retira a brochazos y detrás ya está el escenario
  leave() { const end = () => { gone = true; cancelAnimationFrame(raf); wall?.end(); wall = null; el.remove(); }; el.classList.add('out'); if (!wall || calm) return setTimeout(end, 400); pic.remove(); auto = null; if (sweeping) sweeping.done(); wall.next = wall.cur; wall.gone = 1; sweeping = { ms: 950, done: end }; wake(); },
};

// ── Arranque ──────────────────────────────────────────────────────────────
text(); if (touch) hint.textContent = 'Este muro también se pinta: pásale el dedo'; btn.addEventListener('click', start); cans.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) choose(b.dataset.s); }); cans.addEventListener('dblclick', start);
addEventListener('keydown', e => { if (gone || busy || e.ctrlKey || e.metaKey || e.altKey) return; const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); choose(IDS[(IDS.indexOf(id) + d + IDS.length) % IDS.length], true); } else if (e.key === 'Enter' && !e.target.closest?.('a,#start')) { e.preventDefault(); start(); } });
const cv = $('#wall'); function spray(e) {
  if (!wall || gone) return; const l = e.getCoalescedEvents?.() || [], P = l.length ? l : [e], R = Math.max(46, Math.min(wall.W, wall.H) * .1); for (const q of P) { const x = q.clientX, y = q.clientY; if (!last) last = [x, y]; const dx = x - last[0], dy = y - last[1], D = Math.hypot(dx, dy); if (D > 500) { last = [x, y]; continue; } const n = Math.max(1, Math.ceil(D / (R * .16))); for (let i = 1; i <= n; i++) wall.dab(last[0] + dx * i / n, last[1] + dy * i / n, R * (1 + Math.min(.5, D / 260)), e.buttons ? .5 : .3, .14); if (D < 5 && Math.random() < .05) drip(x, y + R * .2); last = [x, y]; }
  if (!touched) { touched = true; hint.classList.add('off'); } wake();
}
cv.addEventListener('pointermove', spray); cv.addEventListener('pointerdown', e => { last = null; spray(e); }); cv.addEventListener('pointerleave', () => { last = null; }); addEventListener('resize', () => { if (wall && !gone) { wall.size(); wake(); if (wall.cur) show(wall.cur); } });
(async () => {
  try { wall = new Wall(cv); const m = await get(id); wall.cur = m; wall.draw(); cv.classList.add('on'); m.more.then(() => { if (!busy && wall?.cur === m) setTimeout(() => show(m), 250); }); } catch (e) { console.warn(e); wall = null; pic.src = `${IMG}${id}-b.webp${V}`; hint.remove(); }
  setTimeout(warmup, 1200); prefetch(); for (const e of ['pointerenter', 'pointerdown', 'focus']) btn.addEventListener(e, () => motor().catch(() => {}), { once: true });
})();
