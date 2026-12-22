// Todo el sonido se sintetiza: chorro, canica al agitar, caps y ambiente de cada lugar.
export class Sound {
  constructor() { this.muted = false; }
  start() {
    if (this.c) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(); this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : .8; this.out.connect(c.destination);
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = this.loop(); this.hp = c.createBiquadFilter(); this.hp.type = 'highpass'; this.hp.frequency.value = 1800; this.bp = c.createBiquadFilter(); this.bp.type = 'peaking'; this.bp.frequency.value = 5200; this.bp.gain.value = 9; this.bp.Q.value = .7; this.sg = c.createGain(); this.sg.gain.value = 0; s.connect(this.hp).connect(this.bp).connect(this.sg).connect(this.out);
    if (this.want) this.ambient(this.want);
  }
  loop(rate = 1) { const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random()); return s; }
  spray(on, d = .1, w = .03, v = 0) { if (!this.c) return; const t = this.c.currentTime; this.sg.gain.setTargetAtTime(on ? .10 + Math.min(.12, w * 1.2) : 0, t, on ? .012 : .03); if (on) { this.bp.frequency.setTargetAtTime(7200 - Math.min(4200, w * 45000) + v * 180, t, .04); this.hp.frequency.setTargetAtTime(900 + 1600 * Math.min(1, .06 / d), t, .05); } }
  ping(f, t, g = .12, dur = .05) { const c = this.c, o = c.createOscillator(), a = c.createGain(), b = c.createBiquadFilter(); o.type = 'square'; o.frequency.value = f; b.type = 'bandpass'; b.frequency.value = f * 1.7; b.Q.value = 5; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0005, t + dur); o.connect(b).connect(a).connect(this.out); o.start(t); o.stop(t + dur); }
  shake(n = 7) { if (!this.c) return; const t = this.c.currentTime; for (let i = 0; i < n; i++) { this.ping(1500 + Math.random() * 1700, t + i * .085 + Math.random() * .02, .16, .045); this.ping(3600 + Math.random() * 900, t + i * .085 + .012, .06, .03); } }
  click() { if (!this.c) return; const t = this.c.currentTime; this.ping(900, t, .14, .03); this.ping(2300, t + .018, .1, .025); }
  // cartón: roce al desenrollar, golpes de cinta y tirón al despegar
  card(k, T = 1, dly = 0) {
    if (!this.c) return; const c = this.c, t = c.currentTime + dly, s = this.loop(k === 'peel' ? .9 : .7), b = c.createBiquadFilter(), g = c.createGain(); b.type = 'bandpass'; b.Q.value = .8; b.frequency.setValueAtTime(k === 'peel' ? 900 : 1500, t); b.frequency.linearRampToValueAtTime(k === 'peel' ? 3400 : 750, t + T); g.gain.setValueAtTime(0, c.currentTime); g.gain.setValueAtTime(0, t); const n = Math.ceil(T * 24); for (let i = 0; i <= n; i++) g.gain.linearRampToValueAtTime(i === n ? 0 : (k === 'peel' ? .10 : .075) * (.35 + Math.random() * .65) * Math.sin((i + .6) / (n + 1) * Math.PI) ** .5, t + T * (i + .5) / n); s.connect(b).connect(g).connect(this.out); s.stop(t + T + .2);
    if (k === 'roll') { const m = Math.max(2, Math.round(T * 4)); for (let i = 0; i < m; i++) { this.ping(210 + Math.random() * 90, t + T * (i + .7) / m, .16, .05); this.ping(2600 + Math.random() * 900, t + T * (i + .7) / m, .035, .03); } } else this.ping(150, t + T, .12, .09);
  }
  ambient(k) {
    this.want = k; if (!this.c) return; const c = this.c, t = c.currentTime; if (this.am) { const o = this.am; o.g.gain.setTargetAtTime(0, t, .5); setTimeout(() => o.s.forEach(x => x.stop()), 2500); } clearInterval(this.ev);
    const g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(1, t, 1.2); g.connect(this.out); const S = [], layer = (type, f, q, vol, rate, lfo, dep) => { const s = this.loop(rate), b = c.createBiquadFilter(), a = c.createGain(); b.type = type; b.frequency.value = f; b.Q.value = q; a.gain.value = vol; s.connect(b).connect(a).connect(g); S.push(s); if (lfo) { const o = c.createOscillator(), m = c.createGain(); o.frequency.value = lfo; m.gain.value = dep; o.connect(m).connect(a.gain); o.start(); S.push(o); } };
    if (k === 'metro') { layer('lowpass', 90, .8, .5, .4, .05, .2); layer('bandpass', 420, 2, .03, .6, .11, .02); const o = c.createOscillator(), a = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 120; a.gain.value = .004; o.connect(a).connect(g); o.start(); S.push(o); }
    if (k === 'valla') { layer('bandpass', 500, .4, .10, .5, .07, .07); layer('lowpass', 160, .6, .3, .35, .03, .12); }
    if (k === 'mural') { layer('lowpass', 260, .5, .16, .4, .04, .07); layer('bandpass', 1800, .5, .012, .8, .09, .008); this.ev = setInterval(() => { if (document.hidden || Math.random() < .55) return; const n = 2 + Math.random() * 4 | 0, b = 3000 + Math.random() * 1600; for (let i = 0; i < n; i++) { const o = c.createOscillator(), a = c.createGain(), q = c.currentTime + i * .13; o.frequency.setValueAtTime(b, q); o.frequency.exponentialRampToValueAtTime(b * (.75 + Math.random() * .5), q + .08); a.gain.setValueAtTime(0, q); a.gain.linearRampToValueAtTime(.012, q + .02); a.gain.linearRampToValueAtTime(0, q + .09); o.connect(a).connect(g); o.start(q); o.stop(q + .1); } }, 3800); }
    if (k === 'casa') { layer('bandpass', 260, 1.4, .10, .5, .06, .08); layer('highpass', 5000, .4, .004, 1, .13, .003); this.ev = setInterval(() => { if (document.hidden || Math.random() < .6) return; const q = c.currentTime; this.ping(500 + Math.random() * 300, q, .02, .08); }, 2600); }
    this.am = { g, s: S };
  }
  mute(m) { this.muted = m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : .8, this.c.currentTime, .05); }
}
