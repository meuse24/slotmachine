/* ===================== COINS ===================== */
const fx = $('fx'), fg = fx.getContext('2d');

let coins = [], settled = [], pileH = [], FXW = innerWidth, FXH = innerHeight, FXDPR = 1;

// Cache settled coins in a separate layer instead of redrawing them each frame.
const pileCv = document.createElement('canvas'), pg = pileCv.getContext('2d');

// Collision heightfield column width, in viewport CSS pixels.
const BIN = 6;

// Spawn a coin at the tray; it becomes part of the floor pile after landing.
function spawnPayoutCoin() {
  const tr = document.querySelector('.tray').getBoundingClientRect(), silver = Math.random() < .3;
  coins.push({
    x: tr.left + tr.width * (.2 + Math.random() * .6),
    y: tr.top + tr.height * .5,
    vx: (Math.random() - .5) * 480,
    vy: 60 + Math.random() * 240,
    ph: Math.random() * 6,
    vph: 8 + Math.random() * 14,
    r: (silver ? 11 : 15) + Math.random() * 6,
    silver: silver,
    land: true,
    delay: 0,
    tilt: (Math.random() - .5) * .4
  });
}

function coinGrad(c, r, front, ctx = fg) {
  const gr = ctx.createRadialGradient(-r * .3, -r * .3, 1, 0, 0, r);
  if (c.silver) {
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(.5, front ? '#cfd3d8' : '#b4b9c0');
    gr.addColorStop(1, '#5d6268');
  } else {
    gr.addColorStop(0, '#fff6c0');
    gr.addColorStop(.5, front ? '#f2b81c' : '#d79a10');
    gr.addColorStop(1, '#7a4a00');
  }
  return gr;
}

function settleCoin(c) {
  let b = Math.max(0, Math.floor(c.x / BIN));
  const H = i => pileH[i] || 0, cap = FXH * (FXH < 500 ? .17 : FXH > FXW ? .3 : .24), maxB = Math.floor(FXW / BIN) - 1;
  // Spread tall piles toward the nearest lower column to keep coins on screen.
  // Search below the preferred height first, then allow the full height cap.
  if (H(b) > cap * .75) for (const lim of [ cap * .55, cap ]) {
    let nb = -1;
    for (let d = 1; d <= maxB; d++) {
      if (b - d >= 0 && H(b - d) < lim) {
        nb = b - d;
        break;
      }
      if (b + d <= maxB && H(b + d) < lim) {
        nb = b + d;
        break;
      }
    }
    if (nb >= 0) {
      b = nb;
      break;
    }
  }
  for (let k = 0; k < 10; k++) {
    // Roll toward a lower neighbor; a six-pixel drop gives a steep pile slope.
    const l = b > 0 ? H(b - 1) : 1e9, r = b < maxB ? H(b + 1) : 1e9;
    if (l < H(b) - 6 && l <= r) b--; else if (r < H(b) - 6) b++; else break;
 }
  c.x = b * BIN + BIN / 2 + (Math.random() - .5) * 4;
  c.yb = H(b) + c.r * .32;
  c.settled = true;
  pileH[b] = H(b) + c.r * .55;
  [ [ 1, .22 ], [ 2, .08 ] ].forEach(([d, f]) => {
    pileH[b - d] = H(b - d) + c.r * f;
    pileH[b + d] = H(b + d) + c.r * f;
  });
  settled.push(c);
  flatCoin(pg, c);
  SFX.coinLand();
}

function flatCoin(ctx, c) {
  ctx.save();
  ctx.translate(c.x, FXH - c.yb);
  ctx.rotate(c.tilt);
  ctx.scale(1, .36);
  ctx.fillStyle = c.silver ? '#4a4e54' : '#6a4000';
  ctx.beginPath();
  ctx.arc(0, c.r * .45, c.r, 0, 7);
  ctx.fill();
  ctx.fillStyle = coinGrad(c, c.r, true, ctx);
  ctx.beginPath();
  ctx.arc(0, 0, c.r, 0, 7);
  ctx.fill();
  ctx.strokeStyle = c.silver ? 'rgba(70,75,80,.8)' : 'rgba(120,70,0,.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, c.r * .72, 0, 7);
  ctx.stroke();
  ctx.restore();
}

function rebuildPile() {
  pileCv.width = fx.width;
  pileCv.height = fx.height;
  pg.setTransform(FXDPR, 0, 0, FXDPR, 0, 0);
  settled.forEach(c => flatCoin(pg, c));
}

function resizeCoinField(width, height) {
  const sx = width / FXW, sy = height / FXH;
  if (width === FXW && height === FXH) return;
  // Keep the pile anchored to the same relative position, including the window centre.
  for (const c of settled) {
    c.x *= sx;
    c.yb *= sy;
  }
  for (const c of coins) {
    if (c.settled) continue;
    c.x *= sx;
    c.y *= sy;
    c.vx *= sx;
    c.vy *= sy;
  }
  FXW = width;
  FXH = height;
  centerCoinPile();
  // Rebuild the collision surface from the resized pile rather than stale screen columns.
  rebuildPileSurface();
}

function centerCoinPile() {
  if ($('outro').classList.contains('hidden') || !settled.length) return false;
  let left = Infinity, right = -Infinity;
  for (const c of settled) {
    left = Math.min(left, c.x - c.r);
    right = Math.max(right, c.x + c.r);
  }
  const dx = FXW / 2 - (left + right) / 2;
  if (Math.abs(dx) < .01) return false;
  for (const c of settled) c.x += dx;
  for (const c of coins) if (c.land && !c.settled) c.x += dx;
  return true;
}

function rebuildPileSurface() {
  pileH = [];
  for (const c of settled) {
    const b = Math.max(0, Math.floor(c.x / BIN)), top = c.yb + c.r * .23;
    for (let d = -2; d <= 2; d++) {
      if (b + d < 0) continue;
      const h = top - c.r * (Math.abs(d) === 2 ? .47 : Math.abs(d) === 1 ? .33 : 0);
      pileH[b + d] = Math.max(pileH[b + d] || 0, h);
    }
  }
}

function drawCoins(dt) {
  fg.clearRect(0, 0, FXW, FXH);
  if (!coins.length && !settled.length) return;
  if (settled.length) fg.drawImage(pileCv, 0, 0, FXW, FXH);
  coins = coins.filter(c => !c.settled && c.y < FXH + 60);
  for (const c of coins) {
    if (c.delay > 0) {
      c.delay -= dt;
      continue;
    }
    c.vy += 1900 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.ph += c.vph * dt;
    if (c.land) {
      const b = Math.max(0, Math.floor(c.x / BIN)), floor = FXH - (pileH[b] || 0);
      if (c.vy > 0 && c.y + c.r * .35 >= floor) {
        if (c.vy > 420 && !c.bounced) {
          c.vy *= -.32;
          c.vx *= .55;
          c.bounced = true;
          c.y = floor - c.r * .35;
          SFX.coinLand();
        } else {
          settleCoin(c);
          continue;
        }
      }
    }
    const sx = Math.cos(c.ph);
    fg.save();
    fg.translate(c.x, c.y);
    fg.scale(Math.max(.08, Math.abs(sx)), 1);
    fg.fillStyle = coinGrad(c, c.r, sx > 0);
    fg.beginPath();
    fg.arc(0, 0, c.r, 0, 7);
    fg.fill();
    fg.strokeStyle = c.silver ? 'rgba(70,75,80,.9)' : 'rgba(120,70,0,.9)';
    fg.lineWidth = 2;
    fg.beginPath();
    fg.arc(0, 0, c.r * .72, 0, 7);
    fg.stroke();
    fg.restore();
  }
  if (!coins.some(c => c.land && !c.settled) && centerCoinPile()) {
    rebuildPileSurface();
    rebuildPile();
  }
}
