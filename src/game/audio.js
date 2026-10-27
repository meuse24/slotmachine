/* ===================== AUDIO ===================== */
const SFX = {
  ctx: null,
  out: null,
  rev: null,
  noiseBuf: null,
  muted: false,
  motor: null,
  antic: null,
  payout: null,
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const c = this.ctx = new C;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 4;
    comp.attack.value = .003;
    comp.release.value = .2;
    this.out = c.createGain();
    this.out.gain.value = this.muted ? 0 : .85;
    this.out.connect(comp);
    comp.connect(c.destination);
    const conv = c.createConvolver();
    conv.buffer = this.impulse(1.8, 3.2);
    this.rev = c.createGain();
    this.rev.connect(conv);
    conv.connect(this.out);
    const len = c.sampleRate * 2, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = b;
  },
  setMuted(m) {
    this.muted = m;
    if (this.out) this.out.gain.setTargetAtTime(m ? 0 : .85, this.ctx.currentTime, .02);
  },
  // Decaying stereo noise forms the convolution reverb's impulse response.
  impulse(sec, decay) {
    const c = this.ctx, len = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return b;
  },
  bus(wet = 0, parent) {
    const gn = this.ctx.createGain();
    gn.connect(parent || this.out);
    if (wet) {
      const s = this.ctx.createGain();
      s.gain.value = wet;
      gn.connect(s);
      s.connect(this.rev);
    }
    return gn;
  },
  osc(type, f, t, dur, peak, dest, att = .002, fEnd) {
    const c = this.ctx, o = c.createOscillator(), gn = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (fEnd) o.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
    gn.gain.setValueAtTime(1e-4, t);
    gn.gain.linearRampToValueAtTime(peak, t + att);
    gn.gain.exponentialRampToValueAtTime(1e-4, t + att + dur);
    o.connect(gn);
    gn.connect(dest);
    o.start(t);
    o.stop(t + att + dur + .05);
    return o;
  },
  noise(t, dur, peak, dest, ftype, freq, Q = 1) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), gn = c.createGain();
    s.buffer = this.noiseBuf;
    s.loop = true;
    f.type = ftype;
    f.frequency.value = freq;
    f.Q.value = Q;
    gn.gain.setValueAtTime(peak, t);
    gn.gain.exponentialRampToValueAtTime(1e-4, t + dur);
    s.connect(f);
    f.connect(gn);
    gn.connect(dest);
    s.start(t, Math.random());
    s.stop(t + dur + .05);
  },
  // Short ratchet tick for slow reel movement and manual lever travel.
  tick(vol = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, b = this.bus(.04);
    this.noise(t, .018, .22 * vol, b, 'highpass', 2600);
    this.osc('square', 1500 + Math.random() * 300, t, .012, .035 * vol, b);
  },
  // Reel landing combines a low impact with a metallic click.
  thunk(i) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, b = this.bus(.08);
    this.osc('sine', 170 - i * 6, t, .2, .9, b, .001, 46);
    this.noise(t, .06, .55, b, 'lowpass', 850);
    this.noise(t, .025, .25, b, 'bandpass', 3600, 4);
    this.osc('triangle', 410 * (1 + i * .035), t, .07, .12, b);
  },
  button() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, b = this.bus(.03);
    this.noise(t, .02, .3, b, 'bandpass', 2200, 2);
    this.osc('sine', 820, t, .03, .08, b);
  },
  leverLock() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, b = this.bus(.015);
    // Dry, short metal stop; routed through the normal FX mute bus.
    this.noise(t, .035, .28, b, 'bandpass', 950, 1.2);
    this.osc('triangle', 185, t, .065, .19, b, .001, 65);
  },
  lever() {
    // Layer the ratchet, end-of-travel impact and spring return.
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, b = this.bus(.12);
    for (let k = 0; k < 6; k++) {
      this.noise(t + k * .03, .015, .25, b, 'highpass', 2000 + k * 250);
    }
    this.osc('sine', 120, t + .2, .22, .8, b, .001, 40);
    this.noise(t + .2, .08, .5, b, 'lowpass', 700);
    const o = c.createOscillator(), gn = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(320, t + .22);
    o.frequency.exponentialRampToValueAtTime(140, t + .7);
    lfo.frequency.value = 22;
    lg.gain.value = 35;
    lfo.connect(lg);
    lg.connect(o.frequency);
    gn.gain.setValueAtTime(1e-4, t + .22);
    gn.gain.linearRampToValueAtTime(.09, t + .24);
    gn.gain.exponentialRampToValueAtTime(1e-4, t + .75);
    o.connect(gn);
    gn.connect(b);
    o.start(t + .22);
    lfo.start(t + .22);
    o.stop(t + .8);
    lfo.stop(t + .8);
  },
  motorStart() {
    if (!this.ctx || this.motor) return;
    const c = this.ctx;
    const m = c.createGain();
    m.gain.value = 0;
    m.connect(this.out);
    const n = c.createBufferSource();
    n.buffer = this.noiseBuf;
    n.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 240;
    bp.Q.value = .9;
    const ng = c.createGain();
    ng.gain.value = .55;
    n.connect(bp);
    bp.connect(ng);
    ng.connect(m);
    const bp2 = c.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.frequency.value = 2300;
    bp2.Q.value = 2.5;
    const rg = c.createGain();
    rg.gain.value = 0;
    n.connect(bp2);
    bp2.connect(rg);
    rg.connect(m);
    const lfo = c.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = 36;
    const lg = c.createGain();
    lg.gain.value = .16;
    lfo.connect(lg);
    lg.connect(rg.gain);
    const hum = c.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.value = 50;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 170;
    const hg = c.createGain();
    hg.gain.value = .4;
    hum.connect(lp);
    lp.connect(hg);
    hg.connect(m);
    n.start();
    lfo.start();
    hum.start();
    this.motor = {
      m: m,
      nodes: [ n, lfo, hum ]
    };
  },
  motorLevel(x) {
    if (this.motor) this.motor.m.gain.setTargetAtTime(x, this.ctx.currentTime, .05);
  },
  motorStop() {
    if (!this.motor) return;
    const mo = this.motor, t = this.ctx.currentTime;
    this.motor = null;
    mo.m.gain.setTargetAtTime(0, t, .08);
    mo.nodes.forEach(o => o.stop(t + .7));
  },
  // Build anticipation when two BONUS symbols have landed.
  anticOn() {
    if (!this.ctx) return;
    this.anticOff();
    Music.duck(.5);
    const c = this.ctx, t = c.currentTime;
    const g = this.bus(.25);
    g.gain.setValueAtTime(1e-4, t);
    g.gain.linearRampToValueAtTime(.11, t + .15);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(700, t);
    lp.frequency.linearRampToValueAtTime(3800, t + 2.4);
    const trem = c.createGain();
    trem.gain.value = .6;
    const lfo = c.createOscillator();
    lfo.frequency.setValueAtTime(7, t);
    lfo.frequency.linearRampToValueAtTime(20, t + 2.4);
    const lg = c.createGain();
    lg.gain.value = .4;
    lfo.connect(lg);
    lg.connect(trem.gain);
    const nodes = [ lfo ];
    [ [ 1, 'sawtooth' ], [ 1.5, 'square' ], [ 2.004, 'sawtooth' ] ].forEach(([r, type]) => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(196 * r, t);
      o.frequency.exponentialRampToValueAtTime(784 * r, t + 2.6);
      const og = c.createGain();
      og.gain.value = r === 1.5 ? .35 : .5;
      o.connect(og);
      og.connect(lp);
      o.start(t);
      nodes.push(o);
    });
    lp.connect(trem);
    trem.connect(g);
    lfo.start(t);
    this.antic = {
      g: g,
      nodes: nodes
    };
  },
  anticOff() {
    if (!this.antic) return;
    Music.duck(1);
    const a = this.antic, t = this.ctx.currentTime;
    this.antic = null;
    a.g.gain.cancelScheduledValues(t);
    a.g.gain.setTargetAtTime(1e-4, t, .03);
    a.nodes.forEach(o => o.stop(t + .3));
  },
  // Inharmonic partials give the bell its metallic tone.
  bellStrike(t, f0, vol, dest) {
    const b = dest || this.bus(.3);
    [ [ 1, 1, 1.3 ], [ 2.76, .45, .7 ], [ 5.4, .22, .35 ], [ 8.93, .1, .18 ] ].forEach(([r, a, d]) => this.osc('sine', f0 * r, t, d, vol * a, b, .001));
    this.noise(t, .006, vol * .5, b, 'highpass', 5000);
  },
  chime(n) {
    // Accent a BONUS symbol landing.
    if (!this.ctx) return;
    const t = this.ctx.currentTime, b = this.bus(.45);
    const base = [ 784, 988, 1175, 1568, 1976 ][Math.min(n - 1, 4)];
    this.bellStrike(t, base, .22, b);
    this.bellStrike(t + .09, base * 1.5, .15, b);
  },
  rollTick(p) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, b = this.payout || this.bus(.05);
    this.osc('triangle', 650 + p * 700, t, .035, .07, b);
  },
  coin(t) {
    const b = this.payout || this.bus(.2), f = 2800 + Math.random() * 1600;
    this.osc('sine', f, t, .25, .07, b, .001);
    this.osc('sine', f * 1.58, t, .12, .05, b, .001);
    this.osc('sine', f * 2.31, t, .06, .03, b, .001);
    this.noise(t, .01, .12, b, 'highpass', 6000);
  },
  winBass(t, dest, strength = 1) {
    this.osc('sine', 118, t, .32, .72 * strength, dest, .006, 43);
    this.osc('triangle', 82, t, .18, .13 * strength, dest, .004, 39);
    this.noise(t, .025, .08 * strength, dest, 'lowpass', 650);
  },
  startPayout(level, dur) {
    this.stopPayout();
    if (!this.ctx || this.muted) return;
    Music.duck(level === 3 ? .35 : .7);
    const t = this.ctx.currentTime, P = this.payout = this.bus(.08);
    this.winBass(t, P, level === 3 ? 1.1 : level === 2 ? 1 : .8);
    if (level === 3) {
      this.winBass(t + .22, P, .65);
      this.winBass(t + .55, P, .85);
      // Short metallic accents leave room for the track and the bass hit.
      for (let k = 0; k < Math.min(18, dur * 3); k++) this.coin(t + .35 + k * .22);
    }
  },
  stopPayout() {
    Music.duck(1);
    if (!this.payout) return;
    const p = this.payout, t = this.ctx.currentTime;
    this.payout = null;
    p.gain.setTargetAtTime(0, t, .08);
    setTimeout(() => p.disconnect(), 800);
  },
  djTag() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, b = this.bus(.07);
    // Two short filtered vinyl gestures, leaving the selected song untouched.
    this.noise(t, .12, .16, b, 'bandpass', 1400, 3);
    this.osc('sawtooth', 440, t, .13, .045, b, .008, 110);
    this.noise(t + .17, .1, .12, b, 'bandpass', 2300, 2);
    this.osc('triangle', 180, t + .17, .14, .08, b, .006, 540);
  },
  streetScratch() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, b = this.bus(.02);
    // Quiet, brief vinyl gesture; its bus is independent of the selected music.
    this.noise(t, .075, .065, b, 'bandpass', 1650, 2);
    this.osc('triangle', 340, t, .075, .025, b, .004, 100);
  },
  // Cash-out layers an alarm bell with the coin hopper's rattle.
  cashOut(dur) {
    if (!this.ctx) return;
    this.stopPayout();
    Music.duck(.22);
    const c = this.ctx, t = c.currentTime, P = this.payout = this.bus(.25);
    P.gain.value = 1.4;
    [ 523, 659, 784, 1047 ].forEach((f, i) => {
      this.osc('square', f, t + i * .09, .16, .05, P, .005);
    });
    // Alternate two bell tones.
    for (let s = .2, k = 0; s < dur + .8; s += .048, k++) this.bellStrike(t + s, k % 2 ? 2650 : 2150, .45, P);
    const n = c.createBufferSource();
    n.buffer = this.noiseBuf;
    n.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1300;
    bp.Q.value = 2;
    const rg = c.createGain();
    rg.gain.value = 0;
    const lfo = c.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = 24;
    const lg = c.createGain();
    lg.gain.value = .12;
    lfo.connect(lg);
    lg.connect(rg.gain);
    const hum = c.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.value = 70;
    const hl = c.createBiquadFilter();
    hl.type = 'lowpass';
    hl.frequency.value = 220;
    const hg = c.createGain();
    hg.gain.setValueAtTime(0, t);
    hg.gain.linearRampToValueAtTime(.1, t + .2);
    n.connect(bp);
    bp.connect(rg);
    rg.connect(P);
    hum.connect(hl);
    hl.connect(hg);
    hg.connect(P);
    n.start(t);
    lfo.start(t);
    hum.start(t);
    [ n, lfo, hum ].forEach(o => o.stop(t + dur + 1));
  },
  cashEnd() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, b = this.bus(.45);
    [ 1047, 1319, 1568, 2093 ].forEach((f, i) => this.bellStrike(t + i * .09, f, .4, b));
    [ 523, 659, 784 ].forEach(f => this.osc('sawtooth', f, t + .4, 1.2, .035, b, .03));
  },
  coinLand() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (t - (this.lastLand || 0) < .028) return;
    this.lastLand = t;
    this.coin(t);
  },
  // Power-off layers a falling pitch, crackle, impact and closing bells.
  powerDown() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, b = this.bus(.35);
    this.osc('sawtooth', 520, t, .9, .1, b, .005, 28);
    this.osc('sine', 260, t, .9, .25, b, .005, 20);
    this.noise(t, .4, .22, b, 'bandpass', 3200, 1.5);
    this.osc('sine', 90, t + .7, .4, .6, b, .001, 35);
    [ 1568, 1175, 988, 784, 523 ].forEach((f, i) => this.bellStrike(t + 1 + i * .12, f, .08, b));
  }
};

/* ===================== MUSIC ===================== */
// Optional MP3s live under assets/; unavailable tracks must not block gameplay.
// Media elements also support direct file:// use where fetch is restricted.
// Music and FX are independent. duckCur handles gameplay attenuation; reloadDuck
// is a separate multiplier so ending the reload clip cannot cancel a win duck.
const Music = {
  FILES: {
    loop: 'assets/lucky-seven-theme.mp3',
    song: 'assets/lucky-seven-song.mp3'
  },
  els: {},
  want: null,
  duckLvl: 1,
  duckCur: 1,
  reloadDuck: 1,
  enabled: true,
  el(name) {
    let a = this.els[name];
    if (!a) {
      a = this.els[name] = new Audio;
      a.loop = true;
      a.preload = 'auto';
      a.volume = 0;
      a.vol = 0;
      a.target = 0;
      a.rate = 1;
      a.failed = false;
      a.addEventListener('error', () => {
        a.failed = true;
      });
      a.src = this.FILES[name];
    }
    return a;
  },
  play(name, vol, fade = 1) {
    this.want = name;
    for (const n in this.els) if (n !== name) this.fadeTo(this.els[n], 0, fade);
    const a = this.el(name);
    if (a.failed) return;
    // Reuse the media position across screens and after pausing the sound.
    if (this.enabled && a.paused) {
      const pr = a.play();
      if (pr && pr.catch) pr.catch(() => {});
    }
    this.fadeTo(a, vol, fade);
  },
  fadeTo(a, vol, fade) {
    a.target = vol;
    a.rate = Math.abs(vol - a.vol) / Math.max(.05, fade);
  },
  stop(fade = 1) {
    this.want = null;
    for (const n in this.els) this.fadeTo(this.els[n], 0, fade);
  },
  duck(level) {
    this.duckLvl = level;
  },
  applyMute() {
    const on = this.enabled;
    for (const n in this.els) {
      const a = this.els[n];
      if (!on) a.pause(); else if (n === this.want && a.target > 0 && !a.failed && a.paused) {
        const pr = a.play();
        if (pr && pr.catch) pr.catch(() => {});
      }
    }
  },
  // Smooth fades and ducking each frame instead of jumping between volumes.
  tick(dt) {
    const on = this.enabled;
    this.duckCur += (this.duckLvl - this.duckCur) * Math.min(1, dt * (this.duckLvl < this.duckCur ? 8 : 2));
    for (const n in this.els) {
      const a = this.els[n];
      if (a.failed) continue;
      const d = a.target - a.vol, step = a.rate * dt;
      a.vol = Math.abs(d) <= step ? a.target : a.vol + Math.sign(d) * step;
      const v = Math.max(0, Math.min(1, a.vol * this.duckCur * this.reloadDuck * (on ? 1 : 0)));
      if (Math.abs(a.volume - v) > .002) a.volume = v;
      if (a.vol <= 0 && a.target <= 0 && !a.paused) a.pause();
    }
  }
};

const VOL_SONG = .6, VOL_LOOP = .36;

// One-shot at full sample volume; keep the original waveform unclipped.
const ReloadFX = {
  audio: new Audio,
  play() {
    if (SFX.muted) return;
    const a = this.audio;
    a.pause();
    a.currentTime = 0;
    a.volume = 1;
    a.muted = false;
    const p = a.play();
    if (p && p.catch) p.catch(() => {
      Music.reloadDuck = 1;
    });
  },
  stop() {
    this.audio.pause();
    this.audio.currentTime = 0;
    Music.reloadDuck = 1;
  },
  setMuted(m) {
    this.audio.muted = m;
    if (m) this.stop();
  }
};

ReloadFX.audio.preload = 'auto';

ReloadFX.audio.addEventListener('playing', () => {
  Music.reloadDuck = .25;
});

for (const event of [ 'ended', 'pause', 'error' ]) ReloadFX.audio.addEventListener(event, () => {
  Music.reloadDuck = 1;
});

ReloadFX.audio.src = 'assets/reload.wav';

// A fresh document stays OFF until its first user activation, regardless of saved choice.
let themeMode = 0, themeUnlocked = false;

function selectedMusicTrack() {
  return themeMode === 1 ? 'song' : themeMode === 2 ? 'loop' : null;
}

function playSelectedMusic(fade = .5) {
  const track = selectedMusicTrack();
  if (!track) {
    Music.stop(fade);
    return;
  }
  Music.play(track, track === 'song' ? VOL_SONG : VOL_LOOP, fade);
}
