/* ===================== RAP PRESENTATION ===================== */
// Per-spin decoration only. Expiry uses the game clock in seconds; reset also
// cancels Web Animations so a new spin or hidden tab cannot leave a stale tag.
const StreetTag = {
  serial: 0,
  active: false,
  label: '',
  until: 0,
  turbo: false,
  animations: [],
  reset() {
    for (const animation of this.animations) animation.cancel();
    this.animations = [];
    this.active = false;
    $('streetTag').hidden = true;
    document.body.classList.remove('street-active');
  },
  start(t) {
    this.reset();
    this.label = [ 'DROP THAT!', 'BRONX STYLE', 'M24 IN THE HOUSE' ][this.serial++ % 3];
    this.active = true;
    this.turbo = game.turbo;
    const duration = this.turbo ? .22 : .65;
    this.until = t + duration;
    document.body.classList.add('street-active');
    $('streetTag').textContent = this.label;
    $('streetTag').hidden = this.turbo;
    if (!WinFX.motion.matches) {
      this.animations.push($('streetSpray').animate([ {
        opacity: .85,
        strokeDasharray: '1',
        strokeDashoffset: '1'
      }, {
        opacity: .8,
        strokeDasharray: '1',
        strokeDashoffset: '0',
        offset: .7
      }, {
        opacity: 0,
        strokeDasharray: '1',
        strokeDashoffset: '0'
      } ], {
        duration: duration * 1000,
        fill: 'none'
      }));
      if (!this.turbo) this.animations.push($('streetTag').animate([ {
        opacity: 0,
        transform: 'translateX(12px) rotate(-3deg)'
      }, {
        opacity: 1,
        transform: 'translateX(0) rotate(-3deg)',
        offset: .18
      }, {
        opacity: 1,
        offset: .78
      }, {
        opacity: 0,
        transform: 'translateX(0) rotate(-3deg)'
      } ], {
        duration: duration * 1000
      }));
    }
    if (!this.turbo) SFX.streetScratch();
  },
  tick(t) {
    if (this.active && t >= this.until) this.reset();
  }
};

// Highlight only the cells supplied by the currently displayed paid line.
// Cached sprites depend on dimensions and DPR; resize clears the cache.
const ChainReaction = {
  grade: null,
  cells: [],
  line: null,
  cache: new Map,
  reset() {
    this.grade = null;
    this.cells = [];
    this.line = null;
    $('chainMedallion').hidden = true;
    delete $('msg').dataset.chain;
  },
  show(w, grade) {
    const changed = this.grade !== grade || this.line !== w.line;
    this.grade = grade;
    this.cells = w.cells;
    this.line = w.line;
    const medal = $('chainMedallion');
    medal.hidden = false;
    if (medal.textContent !== grade) {
      medal.textContent = grade;
      medal.dataset.grade = grade;
    }
    $('msg').dataset.chain = grade;
    if (changed) fitText($('lineAmount'));
  },
  sprite(width, height) {
    const dpr = Math.min(2, devicePixelRatio || 1), key = `${Math.round(width)}:${Math.round(height)}:${dpr}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const c = mkCanvas(Math.ceil(width * dpr), Math.ceil(height * dpr)), ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);
    const inset = Math.max(4, Math.min(width, height) * .055), rx = width / 2 - inset, ry = height / 2 - inset, points = [], lengths = [ 0 ];
    // Sample a rounded rectangle, then space links by arc length to avoid dense corners.
    for (let i = 0; i <= 200; i++) {
      const a = i / 200 * Math.PI * 2, co = Math.cos(a), si = Math.sin(a);
      points.push([ width / 2 + rx * Math.sign(co) * Math.abs(co) ** .4, height / 2 + ry * Math.sign(si) * Math.abs(si) ** .4 ]);
      if (i) lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    }
    const step = Math.max(6, Math.min(13, width * .12)), count = Math.max(16, Math.ceil(lengths[200] / step));
    let segment = 1;
    for (let k = 0; k < count; k++) {
      const distance = k / count * lengths[200];
      while (lengths[segment] < distance) segment++;
      const p = points[segment - 1], q = points[segment], u = (distance - lengths[segment - 1]) / (lengths[segment] - lengths[segment - 1]);
      ctx.save();
      ctx.translate(p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u);
      ctx.rotate(Math.atan2(q[1] - p[1], q[0] - p[0]));
      ctx.beginPath();
      ctx.ellipse(0, 0, step * .62, step * (k % 2 ? .22 : .34), 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#170f05';
      ctx.lineWidth = Math.max(2.8, step * .34);
      ctx.stroke();
      const gold = ctx.createLinearGradient(0, -step * .35, 0, step * .35);
      gold.addColorStop(0, '#fff0b6');
      gold.addColorStop(.45, '#efc35d');
      gold.addColorStop(1, '#9b641c');
      ctx.strokeStyle = gold;
      ctx.lineWidth = Math.max(1.3, step * .19);
      ctx.stroke();
      ctx.restore();
    }
    this.cache.set(key, c);
    return c;
  },
  draw(w, age) {
    const gap = cw * .04;
    for (const [i, r] of w.cells) {
      const x = i * cw + gap + 2, y = rowTop(r) + 2, width = cw - 2 * gap - 4, height = rowBot(r) - rowTop(r) - 4;
      g.save();
      g.globalAlpha = WinFX.motion.matches ? 1 : Math.min(1, .4 + age / .3);
      g.drawImage(this.sprite(width, height), x, y, width, height);
      if (!WinFX.motion.matches && age < .7) {
        const xx = x + width * (.18 + .64 * Math.min(1, age / .7));
        g.fillStyle = '#fff4ce';
        g.shadowColor = '#ffd76d';
        g.shadowBlur = 7;
        g.fillRect(xx, y + height * .04, Math.max(2, width * .018), Math.max(2, width * .018));
      }
      g.restore();
    }
  }
};

/**
 * Presentation lifecycle: idle -> drop -> impact -> flex. The round's win
 * count-up starts after this intro; these phases never book or modify credits.
 * Reset stops the voice on skip/exit. A late frame must not replay an impact
 * whose intro has already ended (for example after returning from a hidden tab).
 */
const MicDrop = {
  started: null,
  phase: 'idle',
  audio: new Audio('assets/m24-mic-drop.wav'),
  reset() {
    this.started = null;
    this.phase = 'idle';
    this.audio.pause();
    this.audio.currentTime = 0;
    document.body.classList.remove('mic-opening', 'mic-impact');
  },
  start(t) {
    this.reset();
    this.started = t;
    this.phase = 'drop';
    document.body.classList.add('mic-opening');
    showBanner('MIC DROP', '0');
    $('bKicker').textContent = 'M24 · RUN THIS BLOCK';
  },
  tick(t) {
    if (this.started === null) return;
    const age = t - this.started;
    if (age >= .52 && this.phase === 'drop') {
      this.phase = 'impact';
      document.body.classList.add('mic-impact');
      if (!SFX.muted && !document.hidden && age < TIMING.micIntroSeconds) {
        this.audio.currentTime = 0;
        this.audio.volume = .72;
        const p = this.audio.play();
        if (p && p.catch) p.catch(() => {});
      }
    }
    if (age >= TIMING.micIntroSeconds && this.phase !== 'flex') {
      this.phase = 'flex';
      document.body.classList.remove('mic-opening', 'mic-impact');
      if ($('banner').classList.contains('flex-win')) {
        $('bTitle').textContent = 'BIG FLEX';
        $('bKicker').textContent = 'M24 · RUN THIS BLOCK';
      }
    }
  },
  finish() {
    this.reset();
    if ($('banner').classList.contains('flex-win')) $('bTitle').textContent = 'BIG FLEX';
  }
};

MicDrop.audio.preload = 'auto';

// Visual bonus state: idle -> active -> complete -> idle. game.bonus owns the
// actual free-spin count and winnings; this object only updates their labels.
const BlockParty = {
  phase: 'idle',
  enter() {
    this.phase = 'active';
    this.sync();
  },
  reset() {
    this.phase = 'idle';
    this.sync();
  },
  sync() {
    const active = this.phase !== 'idle' && !game.off;
    document.body.classList.toggle('block-party', active);
    $('blockStatus').hidden = !active;
    $('blockStatus').textContent = this.phase === 'complete' ? 'BLOCK PARTY · SESSION COMPLETE' : `BLOCK PARTY · WINS ×${FREE_MULT}`;
    $('betLabel').textContent = active ? 'DROPS LEFT' : 'BET';
    $('winLabel').textContent = active ? 'SESSION CASH' : 'WIN';
  }
};

const blockAtmosphere = document.createElement('div');

blockAtmosphere.className = 'block-atmosphere';

blockAtmosphere.setAttribute('aria-hidden', 'true');

document.body.prepend(blockAtmosphere);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    MicDrop.audio.pause();
    StreetTag.reset();
  }
});

$('window').addEventListener('click', e => {
  if (!e.target.closest('button') && game.roll?.level === 3) {
    finishRollup();
    hideBanner();
    WinFX.reset();
    document.body.classList.remove('party');
  }
});

/* ===================== WIN CELEBRATION ===================== */
const WinFX = {
  kind: null,
  until: 0,
  emitUntil: 0,
  bills: [],
  sparks: [],
  serial: 0,
  acc: 0,
  area: null,
  note: null,
  motion: matchMedia('(prefers-reduced-motion: reduce)'),
  reset() {
    MicDrop.reset();
    this.kind = null;
    this.bills = [];
    this.sparks = [];
    this.acc = 0;
    $('window').classList.remove('win-bass');
    $('bSpin').classList.remove('win-bass');
  },
  reframe() {
    this.area = $('window').getBoundingClientRect();
  },
  banknote() {
    if (this.note) return this.note;
    const c = this.note = mkCanvas(144, 68), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 144, 68);
    gr.addColorStop(0, '#d6e6a8');
    gr.addColorStop(.5, '#91bd82');
    gr.addColorStop(1, '#548966');
    g.fillStyle = gr;
    g.fillRect(0, 0, 144, 68);
    g.strokeStyle = '#234c38';
    g.lineWidth = 3;
    g.strokeRect(2, 2, 140, 64);
    g.lineWidth = 1;
    g.strokeRect(7, 7, 130, 54);
    g.fillStyle = '#335e42';
    g.beginPath();
    g.ellipse(72, 34, 22, 27, 0, 0, 7);
    g.fill();
    g.font = 'bold 38px Georgia,serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#d9e9ae';
    g.fillText('$', 72, 36);
    g.font = 'bold 15px Georgia,serif';
    g.fillStyle = '#234c38';
    g.fillText('100', 26, 20);
    g.fillText('100', 117, 51);
    g.strokeStyle = '#436f4d';
    g.globalAlpha = .4;
    for (let y = 30; y < 57; y += 4) {
      g.beginPath();
      g.moveTo(12, y);
      g.lineTo(43, y);
      g.moveTo(102, y - 20);
      g.lineTo(132, y - 20);
      g.stroke();
    }
    return c;
  },
  start(level, dur) {
    this.reset();
    this.reframe();
    // Decorative randomness is isolated from production reel-stop selection.
    this.rng = mulberry32(41897 + ++this.serial * 31);
    const t = now();
    this.kind = level === 3 ? 'big-flex' : 'bass';
    this.until = t + (level === 3 ? dur + 1.6 : .44);
    this.emitUntil = t + dur;
    if (this.kind === 'bass') {
      if (!this.motion.matches) {
        $('window').classList.add('win-bass');
        $('bSpin').classList.add('win-bass');
      }
    } else if (!this.motion.matches) {
      this.banknote();
      for (let i = 0; i < 14; i++) this.addBill(true);
      for (let i = 0; i < 32; i++) this.addSpark();
    }
  },
  addBill(initial = false) {
    if (this.bills.length >= Math.max(20, Math.min(52, FXW * FXH / 22e3))) return;
    const r = this.rng;
    this.bills.push({
      u: r(),
      v: initial ? r() * .18 - .12 : -.1,
      speed: .23 + r() * .15,
      phase: r() * 6.28,
      age: 0,
      turn: (r() - .5) * 1.2,
      w: Math.max(38, Math.min(82, FXW * .07)) * (.7 + r() * .5)
    });
  },
  addSpark() {
    if (this.sparks.length >= 80) return;
    const a = this.area, r = this.rng, side = r() > .5;
    this.sparks.push({
      x: side ? a.right - 12 : a.left + 12,
      y: a.top + a.height * (.48 + r() * .4),
      vx: (side ? -1 : 1) * (35 + r() * 160),
      vy: -60 - r() * 260,
      life: .65 + r() * .7,
      age: 0,
      size: 1 + r() * 2
    });
  },
  draw(dt, t) {
    if (!this.kind) return;
    if (t >= this.until) {
      this.reset();
      return;
    }
    if (this.kind !== 'big-flex' || this.motion.matches) return;
    if (t < this.emitUntil) {
      this.acc += dt * 15;
      while (this.acc >= 1) {
        this.acc--;
        this.addBill();
        this.addSpark();
        this.addSpark();
      }
    }
    const a = this.area;
    // Bill positions are viewport fractions; spark positions use CSS pixels.
    // Both draw into the DPR-scaled FX canvas without changing the game layout.
    this.bills = this.bills.filter(b => b.v < 1.15);
    for (const b of this.bills) {
      b.age += dt;
      b.v += b.speed * dt;
      const x = (b.u + Math.sin(b.age * 1.7 + b.phase) * .025) * FXW, y = b.v * FXH;
      const behindTitle = x > a.left + a.width * .08 && x < a.right - a.width * .08 && y > a.top + a.height * .22 && y < a.bottom - a.height * .2;
      fg.save();
      fg.globalAlpha = behindTitle ? .12 : .86;
      fg.translate(x, y);
      fg.rotate(Math.sin(b.age + b.phase) * .38 + b.turn);
      fg.scale(Math.max(.25, Math.abs(Math.cos(b.age * 1.9 + b.phase))), 1);
      fg.drawImage(this.note, -b.w / 2, -b.w * .236, b.w, b.w * .472);
      fg.restore();
    }
    this.sparks = this.sparks.filter(p => p.age < p.life);
    fg.save();
    fg.globalCompositeOperation = 'lighter';
    fg.shadowColor = '#ffc956';
    fg.shadowBlur = 5;
    for (const p of this.sparks) {
      p.age += dt;
      p.vy += 380 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      fg.globalAlpha = Math.max(0, 1 - p.age / p.life);
      fg.strokeStyle = p.age < .2 ? '#fff1b5' : '#efb33e';
      fg.lineWidth = p.size;
      fg.beginPath();
      fg.moveTo(p.x, p.y);
      fg.lineTo(p.x - p.vx * .025, p.y - p.vy * .025);
      fg.stroke();
    }
    fg.restore();
  }
};

WinFX.motion.addEventListener('change', () => {
  if (WinFX.motion.matches) {
    for (const animation of StreetTag.animations) animation.cancel();
    StreetTag.animations = [];
  }
  if (WinFX.motion.matches) {
    WinFX.bills = [];
    WinFX.sparks = [];
    $('window').classList.remove('win-bass');
    $('bSpin').classList.remove('win-bass');
  }
});
