/* ===================== SYMBOL ARTWORK ===================== */
const SPR = 220;

function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function rrect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// Optimized copies of the supplied assets/source/bilder/ artwork, embedded for file:// and offline play.
const ARTWORK_SOURCES = __ARTWORK_SOURCES__;

const ARTWORK_IMAGES = {};

let symbolsLoaded = false;

const symbolAssetsReady = Promise.all(Object.entries(ARTWORK_SOURCES).map(([name, src]) => new Promise((resolve, reject) => {
  const image = ARTWORK_IMAGES[name] = new Image;
  image.onload = resolve;
  image.onerror = () => reject(new Error('Cannot load artwork: ' + name));
  image.src = src;
})));

const displayAssetsReady = Promise.all([ symbolAssetsReady, document.fonts.ready ]);

function drawArtwork(g, s, name) {
  const image = ARTWORK_IMAGES[name];
  if (!image?.complete || !image.naturalWidth) return;
  g.drawImage(image, s * .02, s * .02, s * .96, s * .96);
}

const SPRITES = SYM.map(() => ({
  sharp: mkCanvas(SPR, SPR),
  blur: mkCanvas(SPR, SPR),
  gold: mkCanvas(SPR, SPR)
}));

function refreshSprites() {
  SYM.forEach((name, index) => {
    const {sharp: sharp, blur: blur} = SPRITES[index], fg = sharp.getContext('2d'), bg = blur.getContext('2d');
    fg.clearRect(0, 0, SPR, SPR);
    drawArtwork(fg, SPR, name);
    const gold = SPRITES[index].gold, gg = gold.getContext('2d'), mask = mkCanvas(SPR, SPR), mg = mask.getContext('2d');
    mg.drawImage(sharp, 0, 0);
    mg.globalCompositeOperation = 'source-in';
    mg.fillStyle = '#ffcf58';
    mg.fillRect(0, 0, SPR, SPR);
    gg.clearRect(0, 0, SPR, SPR);
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) gg.drawImage(mask, Math.cos(a) * SPR * .012, Math.sin(a) * SPR * .012);
    bg.clearRect(0, 0, SPR, SPR);
    for (let k = -7; k <= 7; k++) {
      bg.globalAlpha = .13;
      bg.drawImage(sharp, 0, k * SPR * .028);
    }
  });
}

refreshSprites();

/* ===================== REELS ===================== */
const VMAX = 26, ACC = 150, ALPHA = .5, THMAX = .875;

const cv = $('reels'), g = cv.getContext('2d');

let W = 0, H = 0, cw = 0, R = 0, cy = 0, cellMid = 1, ASPECT = .59, stripGrad, shadeGrad, divGrad, stripTexture;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = cv.clientWidth;
  H = cv.clientHeight;
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  cw = W / 5;
  R = H / 2 / Math.sin(THMAX);
  cy = H / 2;
  cellMid = 2 * R * Math.sin(ALPHA / 2);
  stripGrad = g.createLinearGradient(0, 0, 0, H);
  stripGrad.addColorStop(0, '#292c33');
  stripGrad.addColorStop(.25, '#555a63');
  stripGrad.addColorStop(.5, '#858a92');
  stripGrad.addColorStop(.75, '#555a63');
  stripGrad.addColorStop(1, '#292c33');
  if (!stripTexture) {
    const texture = mkCanvas(96, 96), tg = texture.getContext('2d'), pixels = tg.createImageData(96, 96), rng = mulberry32(8241);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = rng() > .55 ? 255 : 0;
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
      pixels.data[i + 3] = Math.floor(rng() * 13);
    }
    tg.putImageData(pixels, 0, 0);
    stripTexture = g.createPattern(texture, 'repeat');
  }
  shadeGrad = g.createLinearGradient(0, 0, 0, H);
  shadeGrad.addColorStop(0, 'rgba(0,0,0,.82)');
  shadeGrad.addColorStop(.13, 'rgba(0,0,0,.32)');
  shadeGrad.addColorStop(.3, 'rgba(255,255,255,.04)');
  shadeGrad.addColorStop(.42, 'rgba(0,0,0,0)');
  shadeGrad.addColorStop(.7, 'rgba(0,0,0,.04)');
  shadeGrad.addColorStop(.87, 'rgba(0,0,0,.35)');
  shadeGrad.addColorStop(1, 'rgba(0,0,0,.85)');
  const gap = cw * .04;
  divGrad = g.createLinearGradient(0, 0, gap * 2, 0);
  divGrad.addColorStop(0, '#111');
  divGrad.addColorStop(.4, '#555');
  divGrad.addColorStop(.6, '#333');
  divGrad.addColorStop(1, '#0a0a0a');
  // Match the coin layer to the visible viewport and device pixel ratio.
  resizeCoinField(Math.min(document.documentElement.clientWidth, innerWidth), Math.min(document.documentElement.clientHeight, innerHeight));
  fx.width = Math.round(FXW * dpr);
  fx.height = Math.round(FXH * dpr);
  fx.style.width = FXW + 'px';
  fx.style.height = FXH + 'px';
  fg.setTransform(dpr, 0, 0, dpr, 0, 0);
  FXDPR = dpr;
  rebuildPile();
  WinFX.reframe();
  ChainReaction.cache.clear();
}

const rowY = r => cy + R * Math.sin((r - 1) * ALPHA);

const rowTop = r => cy + R * Math.sin((r - 1) * ALPHA - ALPHA / 2);

const rowBot = r => cy + R * Math.sin((r - 1) * ALPHA + ALPHA / 2);

/**
 * Motion lifecycle: idle -> wait -> windup -> accel -> spin -> decel -> bounce
 * -> idle. Position is measured in strip symbols, velocity in symbols/second.
 * The round scheduler requests a stop only at full speed; landing triggers
 * sound/anticipation, while settling marks the reel ready for result handling.
 */
class Reel {
  constructor(i, strip) {
    this.i = i;
    this.strip = strip;
    this.N = strip.length;
    this.pos = randInt(this.N);
    this.vel = 0;
    this.state = 'idle';
    this.antic = false;
    this.lastK = Math.floor(this.pos);
  }
  start(t) {
    this.state = 'wait';
    this.tStart = t;
  }
  canStop() {
    return this.state === 'spin';
  }
  stopAt(s, t) {
    // Rebase the blurred strip about five symbols before the preselected stop.
    // Preserve its fractional position to avoid a visible motion discontinuity.
    const f = this.pos - Math.floor(this.pos);
    this.pos = s - 5 + f;
    this.lastK = Math.floor(this.pos);
    this.T = s;
    this.pS = this.pos;
    this.v0 = this.vel;
    this.ve = game.turbo ? 6 : 4.6;
    // Constant deceleration: distance = average velocity * duration.
    this.dur = 2 * (this.T - this.pos) / (this.v0 + this.ve);
    this.ts = t;
    this.state = 'decel';
  }
  update(t, dt) {
    switch (this.state) {
     case 'wait':
      if (t >= this.tStart) {
        this.state = 'windup';
        this.tw = t;
        this.p0 = this.pos;
      }
      break;

     case 'windup':
      {
        const u = (t - this.tw) / .15;
        if (u < 1) {
          this.pos = this.p0 - .32 * Math.sin(u * Math.PI / 2);
        } else {
          this.pos = this.p0 - .32;
          this.vel = 0;
          this.state = 'accel';
        }
        break;
      }

     case 'accel':
      this.vel = Math.min(VMAX, this.vel + ACC * dt);
      this.pos += this.vel * dt;
      if (this.vel >= VMAX) this.state = 'spin';
      break;

     case 'spin':
      this.pos += this.vel * dt;
      break;

     case 'decel':
      {
        const tau = t - this.ts;
        if (tau >= this.dur) {
          this.pos = this.T;
          this.vel = this.ve;
          this.state = 'bounce';
          onLand(this.i);
        } else {
          const a = (this.ve - this.v0) / this.dur;
          this.pos = this.pS + this.v0 * tau + .5 * a * tau * tau;
          this.vel = this.v0 + a * tau;
        }
        break;
      }

     case 'bounce':
      {
        // Damped landing spring: 5.5 Hz, damping ratio .3. Six integration
        // substeps keep the rebound stable at normal frame intervals.
        const w = 2 * Math.PI * 5.5, z = .3, n = 6, h = dt / n;
        for (let k = 0; k < n; k++) {
          const x = this.pos - this.T;
          this.vel += (-w * w * x - 2 * z * w * this.vel) * h;
          this.pos += this.vel * h;
        }
        if (Math.abs(this.pos - this.T) < .0015 && Math.abs(this.vel) < .04) {
          this.pos = mod(this.T, this.N);
          this.T = this.pos;
          this.vel = 0;
          this.state = 'idle';
          onSettle(this.i);
        }
        break;
      }
    }
    const k = Math.floor(this.pos);
    if (k !== this.lastK) {
      this.lastK = k;
      if (this.state === 'decel' || this.state === 'accel' && this.vel < 14) {
        if (!game.off) SFX.tick(this.state === 'decel' ? 1 : .6);
      }
    }
  }
}

const reels = strips.map((s, i) => new Reel(i, s));

function drawReels(t, hl) {
  g.clearRect(0, 0, W, H);
  const gap = cw * .04;
  for (const r of reels) {
    const rx = r.i * cw + gap, rw = cw - 2 * gap;
    g.fillStyle = stripGrad;
    g.fillRect(rx, 0, rw, H);
    g.fillStyle = stripTexture;
    g.fillRect(rx, 0, rw, H);
    const blur = Math.max(0, Math.min(1, (Math.abs(r.vel) - 5) / (VMAX - 9)));
    const kMin = Math.floor(r.pos - 3), kMax = Math.ceil(r.pos + 1);
    for (let k = kMin; k <= kMax; k++) {
      const rv = r.pos - k, th = (rv - 1) * ALPHA, a0 = th - ALPHA / 2, a1 = th + ALPHA / 2;
      if (a1 <= -THMAX - .05 || a0 >= THMAX + .05) continue;
      const y0 = cy + R * Math.sin(Math.max(-1.57, a0)), y1 = cy + R * Math.sin(Math.min(1.57, a1));
      const ch = y1 - y0, mid = (y0 + y1) / 2;
      g.fillStyle = 'rgba(0,0,0,.1)';
      g.fillRect(rx, y0 - .5, rw, 1);
      const sp = SPRITES[r.strip[mod(k, r.N)]], row = Math.round(rv);
      const lit = hl && r.state === 'idle' && row >= 0 && row <= 2 && hl.set.has(r.i * 3 + row);
      const pop = lit && !WinFX.motion.matches ? Math.sin(Math.PI * Math.min(1, hl.age / .55)) * .1 : 0;
      const sc = 1 + pop;
      // Project symbol height onto the cylindrical drum: square at the center,
      // vertically compressed at the top/bottom, with width held constant.
      const s0 = Math.min(rw * .86, cellMid * .86) * sc, dw = s0, dh = s0 * ch / cellMid, dx = rx + rw / 2 - dw / 2;
      if (lit) {
        g.save();
        g.shadowColor = '#ffc640';
        g.shadowBlur = cw * .06;
        g.drawImage(sp.gold, dx, mid - dh / 2, dw, dh);
        g.restore();
      }
      if (blur < 1) {
        g.globalAlpha = 1 - blur;
        g.drawImage(sp.sharp, dx, mid - dh / 2, dw, dh);
      }
      if (blur > 0) {
        g.globalAlpha = blur;
        g.drawImage(sp.blur, dx, mid - dh / 2, dw, dh);
      }
      g.globalAlpha = 1;
      if (hl && !lit) {
        g.fillStyle = 'rgba(0,0,0,.42)';
        g.fillRect(rx, y0, rw, ch);
      }
    }
  }
  g.fillStyle = shadeGrad;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i <= 5; i++) {
    g.save();
    g.translate(i * cw - gap, 0);
    g.fillStyle = divGrad;
    g.fillRect(0, 0, gap * 2, H);
    g.restore();
  }
  for (const r of reels) {
    if (!r.antic || r.state === 'idle') continue;
    const rx = r.i * cw + gap, rw = cw - 2 * gap, a = .5 + .5 * Math.sin(t * 16);
    g.save();
    g.fillStyle = `rgba(255,200,40,${.08 + .08 * a})`;
    g.fillRect(rx, 0, rw, H);
    g.strokeStyle = `rgba(255,220,60,${.6 + .4 * a})`;
    g.lineWidth = 4;
    g.shadowColor = '#ffcc00';
    g.shadowBlur = 22;
    g.strokeRect(rx + 2, 2, rw - 4, H - 4);
    g.restore();
  }
}

const LINE_COLORS = [ '#ff3355', '#33ddff', '#66ff66', '#ffcc00', '#ff66ff', '#ff8800', '#00ffaa', '#aa88ff', '#ffffff', '#ff5e3a' ];

function drawWinOverlay(list, age) {
  const gap = cw * .04;
  for (const w of list) {
    const col = '#ffd36a', progress = WinFX.motion.matches ? 1 : Math.min(1, age / .65);
    if (w.line >= 0) {
      const cells = LINES[w.line].map((r, i) => [ i * cw + cw / 2, rowY(r) ]);
      const pts = [ [ 0, cells[0][1] ], ...cells, [ W, cells[4][1] ] ];
      const lengths = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
      let remaining = lengths.reduce((a, b) => a + b, 0) * progress;
      g.save();
      g.lineJoin = 'round';
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(...pts[0]);
      for (let i = 0; i < lengths.length && remaining > 0; i++) {
        const u = Math.min(1, remaining / lengths[i]);
        g.lineTo(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u);
        remaining -= lengths[i];
      }
      g.strokeStyle = 'rgba(0,0,0,.8)';
      g.lineWidth = Math.max(4, cw * .045);
      g.stroke();
      g.strokeStyle = col;
      g.lineWidth = Math.max(2, cw * .018);
      g.shadowColor = '#ffb820';
      g.shadowBlur = 10;
      g.stroke();
      g.restore();
    }
    g.save();
    g.strokeStyle = col;
    g.lineWidth = Math.max(2, cw * .018);
    g.shadowColor = col;
    g.shadowBlur = 8;
    for (const [i, r] of w.cells) {
      const x = i * cw + gap + 4, y = rowTop(r) + 4, width = cw - 2 * gap - 8, height = rowBot(r) - rowTop(r) - 8, l = Math.min(width, height) * .16;
      g.beginPath();
      for (const [xx, yy, sx, sy] of [ [ x, y, 1, 1 ], [ x + width, y, -1, 1 ], [ x, y + height, 1, -1 ], [ x + width, y + height, -1, -1 ] ]) {
        g.moveTo(xx + sx * l, yy);
        g.lineTo(xx, yy);
        g.lineTo(xx, yy + sy * l);
      }
      g.stroke();
    }
    g.restore();
    if (ChainReaction.grade && w.line >= 0) ChainReaction.draw(w, age);
  }
}
