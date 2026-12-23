// Todo el sonido se sintetiza: chorro, canica al agitar, caps y ambiente de cada lugar.
export class Sound {
  constructor() { this.muted = false; this.vol = { all: .8, fx: .8, amb: .4 }; }
  start() {
    if (this.c) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(); this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination); for (const k of ['fx', 'amb']) { this[k] = c.createGain(); this[k].connect(this.out); } this.volume();
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = this.loop(); this.hp = c.createBiquadFilter(); this.hp.type = 'highpass'; this.hp.frequency.value = 1800; this.bp = c.createBiquadFilter(); this.bp.type = 'peaking'; this.bp.frequency.value = 5200; this.bp.gain.value = 9; this.bp.Q.value = .7; this.sg = c.createGain(); this.sg.gain.value = 0; s.connect(this.hp).connect(this.bp).connect(this.sg).connect(this.fx);
    if (this.want) this.ambient(this.want);
  }
  loop(rate = 1) { const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random()); return s; }
  spray(on, d = .1, w = .03, v = 0) { if (!this.c) return; const t = this.c.currentTime; this.sg.gain.setTargetAtTime(on ? .10 + Math.min(.12, w * 1.2) : 0, t, on ? .012 : .03); if (on) { this.bp.frequency.setTargetAtTime(7200 - Math.min(4200, w * 45000) + v * 180, t, .04); this.hp.frequency.setTargetAtTime(900 + 1600 * Math.min(1, .06 / d), t, .05); } }
  ping(f, t, g = .12, dur = .05) { const c = this.c, o = c.createOscillator(), a = c.createGain(), b = c.createBiquadFilter(); o.type = 'square'; o.frequency.value = f; b.type = 'bandpass'; b.frequency.value = f * 1.7; b.Q.value = 5; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0005, t + dur); o.connect(b).connect(a).connect(this.fx); o.start(t); o.stop(t + dur); }
  shake(n = 7) { if (!this.c) return; const t = this.c.currentTime; for (let i = 0; i < n; i++) { this.ping(1500 + Math.random() * 1700, t + i * .085 + Math.random() * .02, .16, .045); this.ping(3600 + Math.random() * 900, t + i * .085 + .012, .06, .03); } }
  click() { if (!this.c) return; const t = this.c.currentTime; this.ping(900, t, .14, .03); this.ping(2300, t + .018, .1, .025); }
  // cartón: roce al desenrollar, golpes de cinta y tirón al despegar
  card(k, T = 1, dly = 0) {
    if (!this.c) return; const c = this.c, t = c.currentTime + dly, s = this.loop(k === 'peel' ? .9 : .7), b = c.createBiquadFilter(), g = c.createGain(); b.type = 'bandpass'; b.Q.value = .8; b.frequency.setValueAtTime(k === 'peel' ? 900 : 1500, t); b.frequency.linearRampToValueAtTime(k === 'peel' ? 3400 : 750, t + T); g.gain.setValueAtTime(0, c.currentTime); g.gain.setValueAtTime(0, t); const n = Math.ceil(T * 24); for (let i = 0; i <= n; i++) g.gain.linearRampToValueAtTime(i === n ? 0 : (k === 'peel' ? .10 : .075) * (.35 + Math.random() * .65) * Math.sin((i + .6) / (n + 1) * Math.PI) ** .5, t + T * (i + .5) / n); s.connect(b).connect(g).connect(this.fx); s.stop(t + T + .2);
    if (k === 'roll') { const m = Math.max(2, Math.round(T * 4)); for (let i = 0; i < m; i++) { this.ping(210 + Math.random() * 90, t + T * (i + .7) / m, .16, .05); this.ping(2600 + Math.random() * 900, t + T * (i + .7) / m, .035, .03); } } else this.ping(150, t + T, .12, .09);
  }
  // Ambiente: solo sonidos sueltos y suaves. Nada de ruido continuo, que suena a viento y cansa.
  note(f, t, dur, g, { type = 'sine', to = f, cut = 0 } = {}) { const c = this.c, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + dur); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + Math.min(.03, dur * .3)); a.gain.linearRampToValueAtTime(0, t + dur); let n = o; if (cut) { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = cut; n = o.connect(b); } n.connect(a).connect(this.am.g); o.start(t); o.stop(t + dur + .02); }
  bird(g) { const c = this.c, n = 2 + Math.random() * 4 | 0, b = 2700 + Math.random() * 1500; for (let i = 0; i < n; i++) this.note(b, c.currentTime + i * .13, .09, g, { to: b * (.75 + Math.random() * .5) }); }
  ambient(k) {
    this.want = k; if (!this.c) return; const c = this.c, t = c.currentTime; clearTimeout(this.ev); if (this.am) { const o = this.am; o.g.gain.setTargetAtTime(0, t, .3); setTimeout(() => o.g.disconnect(), 2000); }
    const g = c.createGain(); g.gain.value = 1; g.connect(this.amb); this.am = { g }; const R = Math.random;
    const E = {
      metro: [[5, 11], () => { const q = c.currentTime, f = 900 + R() * 500; for (let i = 0; i < 4; i++) this.note(f, q + i * .19, .1, .05 * .45 ** i, { to: f * 1.5 }); }],   // gota y su eco
      valla: [[9, 22], () => { const q = c.currentTime; if (R() < .45) { const d = .18 + R() * .3; for (const f of [392, 494]) this.note(f, q, d, .012, { type: 'triangle', cut: 700 }); } else for (let i = 0; i < 5; i++) this.note(4100, q + i * .07, .04, .006); }],   // bocina lejana o grillo
      mural: [[4, 10], () => this.bird(.014)],
      casa: [[6, 15], () => { if (R() < .6) this.bird(.008); else { const q = c.currentTime, f = 150 + R() * 60; this.note(f, q, .28, .03, { type: 'triangle', to: f * 1.25, cut: 600 }); } }],   // pájaro fuera o madera que cruje
    }[k]; if (!E) return; const [[a, b], fn] = E, next = () => { this.ev = setTimeout(() => { if (!document.hidden && c.state === 'running') fn(); next(); }, (a + R() * (b - a)) * 1000); }; next();
  }
  // volúmenes de 0 a 1; al cuadrado, para que el recorrido se oiga parejo
  volume(v) { Object.assign(this.vol, v); if (!this.c) return; const t = this.c.currentTime, q = x => x * x; this.out.gain.setTargetAtTime(this.muted ? 0 : q(this.vol.all) * 1.25, t, .03); this.fx.gain.setTargetAtTime(q(this.vol.fx) * 1.56, t, .03); this.amb.gain.setTargetAtTime(q(this.vol.amb) * 2, t, .03); }
  mute(m) { this.muted = m; this.volume(); }
}

// una sola mesa de sonido para el menú y el juego
export const sound = new Sound();
