/* ===================== LOOP ===================== */
let lastT = now();

function frame() {
  // Some Firefox fullscreen transitions publish the new viewport before resize.
  if (Math.min(document.documentElement.clientWidth, innerWidth) !== layoutViewportW || Math.min(document.documentElement.clientHeight, innerHeight) !== layoutViewportH) layout();
  const t = now(), dt = Math.min(.05, t - lastT);
  lastT = t;
  schedule(t);
  reels.forEach(r => r.update(t, dt));
  updateRoll(t);
  MicDrop.tick(t);
  StreetTag.tick(t);
  updateCash(t);
  Music.tick(dt);
  syncGhettoSound();
  LogoPulse.tick();
  const hl = highlight(t);
  drawReels(t, hl);
  if (hl) drawWinOverlay(hl.list, hl.age);
  drawCoins(dt);
  WinFX.draw(dt, t);
  if (game.roll) updateUI();
  requestAnimationFrame(frame);
}

/* ===================== VIEWPORT-FITTED LAYOUT ===================== */
let K = 1, layoutViewportW = 0, layoutViewportH = 0;

function applyCab(w, aspect) {
  const root = document.documentElement.style;
  K = Math.max(.45, Math.min(1.15, w / 900));
  root.setProperty('--u', w / 100 + 'px');
  root.setProperty('--k', K);
  $('cabinet').style.width = w + 'px';
  cv.style.height = Math.round(cv.clientWidth * aspect) + 'px';
  // lever pivot at the height of the reel centre
  const lw = $('leverWrap');
  lw.style.marginTop = '0px';
  const wr = $('window').getBoundingClientRect(), lr = lw.getBoundingClientRect();
  lw.style.marginTop = Math.max(0, wr.top + wr.height / 2 - lr.top - PIVOT * K) + 'px';
}

// Finds the cabinet width and reel height (aspect) that fill the window best.
// Width-limited: reels get taller (up to AMAX). Height-limited: reels get wider (down to AMIN).
function layout() {
  document.querySelectorAll('.number-display').forEach(el => el.style.fontSize = '');
  // Bound by both layout and visible viewport: Firefox may report a stale root
  // size during fullscreen; Android can temporarily report a larger inner size.
  const de = document.documentElement, viewportW = Math.min(de.clientWidth, innerWidth), viewportH = Math.min(de.clientHeight, innerHeight);
  layoutViewportW = viewportW;
  layoutViewportH = viewportH;
  const M = Math.min(14, Math.min(viewportW, viewportH) * .025);
  const availW = viewportW - 2 * M, availH = viewportH - 2 * M, AMIN = .46, AMAX = .95, WMAX = 1400;
  let w = Math.min(1000, availW), a = .59;
  for (let it = 0; it < 10; it++) {
    applyCab(w, a);
    const sr = $('stage').getBoundingClientRect(), cvW = cv.clientWidth, cvH = cv.clientHeight;
    const pad = w - cvW, extraW = sr.width - cvW, extraH = sr.height - cvH;
    let nw = Math.min(WMAX, availW - extraW + pad), na = (availH - extraH) / (nw - pad);
    if (na < AMIN) {
      na = AMIN;
      nw = (availH - extraH) / AMIN + pad;
    }
    na = Math.min(AMAX, na);
    nw = Math.max(240, nw);
    if (Math.abs(nw - w) < .5 && Math.abs(na - a) < .002) break;
    w = nw;
    a = na;
  }
  w = Math.floor(w);
  applyCab(w, a);
  // safety: never overflow vertically
  const over = $('stage').getBoundingClientRect().height - availH;
  if (over > 0) {
    a = Math.max(.3, a - over / cv.clientWidth);
    applyCab(w, a);
  }
  ASPECT = a;
  resize();
  fitDisplays();
}

addEventListener('resize', layout);

document.addEventListener('fullscreenchange', layout);

document.addEventListener('webkitfullscreenchange', layout);

addEventListener('orientationchange', layout);

if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);

/* ===================== START / EXIT ===================== */ game.off = true;

let sessionStart = game.credits;

function enterFullscreen() {
  const de = document.documentElement, f = de.requestFullscreen || de.webkitRequestFullscreen;
  if (!f || document.fullscreenElement || document.webkitFullscreenElement) return;
  try {
    const p = f.call(de, {
      navigationUI: 'hide'
    });
    if (p && p.catch) p.catch(() => {});
  } catch (e) {}
}

function exitFullscreen() {
  const f = document.exitFullscreen || document.webkitExitFullscreen;
  if (!f || !(document.fullscreenElement || document.webkitFullscreenElement)) return;
  try {
    const p = f.call(document);
    if (p && p.catch) p.catch(() => {});
  } catch (e) {}
}

function showIntro() {
  $('introHint').textContent = `Your credits: ${fmt(game.credits)} · ` + (SFX.ctx && Music.enabled ? 'Sound on · Full screen' : 'RAP VIBES: OFF / VOC / INST');
  $('intro').classList.remove('hidden');
}

let cashedOut = 0;

function showOutroStats() {
  const d = cashedOut - sessionStart, o = $('oSession');
  setDisplay('oCredits', fmt(cashedOut));
  setDisplay(o, (d > 0 ? '+' : d < 0 ? '−' : '±') + fmt(Math.abs(d)));
  o.classList.toggle('up', d > 0);
  o.classList.toggle('down', d < 0);
}

// Capture the first click anywhere on the start screen, including its controls.
// Theme/start buttons handle their own track choice and fullscreen request.
document.addEventListener('click', e => {
  if (themeUnlocked || $('intro').classList.contains('hidden')) return;
  themeUnlocked = true;
  if (e.target.closest?.('.ghetto-sound,#bLoad')) return;
  SFX.init();
  themeMode = 1;
  try {
    localStorage.setItem('lucky7.theme', '1');
  } catch (e) {}
  applySound();
  playSelectedMusic(.35);
  syncGhettoSound();
  if (!e.target.closest?.('button,a')) enterFullscreen();
  showIntro();
}, true);

$('bLoad').addEventListener('click', () => {
  if ($('bLoad').disabled) return;
  if (themeMode === 0) {
    themeMode = 1;
    try {
      localStorage.setItem('lucky7.theme', '1');
    } catch (e) {}
  }
  SFX.init();
  applySound();
  playSelectedMusic(.55);
 // Preserve the selected theme across screens.
 ReloadFX.play();
  enterFullscreen();
  if (game.credits < 1000) {
    game.credits = 1000;
    save();
  }
  // Record the opening balance after any refill for the session summary.
 sessionStart = game.credits;
  $('intro').classList.add('hidden');
  game.off = false;
  setMsg('Pull the lever or press DROP IT');
  updateUI();
  if (game.bonus.remaining > 0) afterRound();
});

function exitGame() {
  if (game.off) return;
  game.off = true;
  game.auto = false;
  RoundFlow.cancelAll();
  resetRoundPresentation();
  $('creditOverlay').hidden = true;
  BlockParty.reset();
  // Discard only the visual count-up; the win is already in the ledger.
  game.roll = null;
 SFX.anticOff();
  SFX.stopPayout();
  if (game.spinning) quickStop();
  const waitReels = () => {
    if (game.spinning) {
      RoundFlow.schedule('exit-wait', TIMING.exitPollMs, waitReels);
      return;
    }
    cashOut();
  };
  waitReels();
}

// Visual cash-out: coins leave the tray while the displayed balance counts down.
function cashOut() {
  const total = game.credits;
  cashedOut = total;
  if (total <= 0) {
    setMsg('Nothing to pay out. Bye!');
    powerOff();
    return;
  }
  const dur = Math.min(8, 3 + Math.log10(total));
  game.cash = {
    total: total,
    start: now(),
    dur: dur,
    n: Math.round(Math.min(380, FXW * FXH / 1100, Math.max(60, total / 4))),
    out: 0
  };
  document.body.classList.add('party');
  document.querySelector('.tray').classList.add('paying');
  showBanner('CASH OUT', '0');
  setMsg('Paying out… Tap to go faster');
  SFX.cashOut(dur);
}

function updateCash(t) {
  const c = game.cash;
  if (!c) return;
  const u = Math.min(1, (t - c.start) / c.dur), want = Math.floor(u * c.n);
  while (c.out < want) {
    spawnPayoutCoin();
    c.out++;
  }
  const paid = Math.round(c.total * u);
  setDisplay('bAmount', fmt(paid));
  setDisplay('mCredits', fmt(c.total - paid));
  setDisplay('mWin', fmt(paid));
  if (u < 1) return;
  game.cash = null;
  game.credits = 0;
  save();
  document.querySelector('.tray').classList.remove('paying');
  SFX.stopPayout();
  SFX.cashEnd();
  showBanner('PAID OUT', fmt(c.total) + ' CREDITS');
  setMsg(`You cashed out ${fmt(c.total)} credits!`);
  RoundFlow.schedule('power-off', TIMING.payoutDoneMs, powerOff);
}

// Shorten the remaining cash-out time without jumping its current progress.
addEventListener('pointerdown', () => {
  const c = game.cash;
  if (!c) return;
  const t = now(), u = Math.min(.99, (t - c.start) / c.dur);
  if ((1 - u) * c.dur <= .8) return;
  c.dur = .8 / (1 - u);
  c.start = t - u * c.dur;
});

function powerOff() {
  window.dispatchEvent(new Event('lucky7:round-finished'));
  SFX.motorStop();
  SFX.powerDown();
  Music.stop(.8);
  hideBanner();
  document.body.classList.remove('party');
  $('stage').classList.add('crt-off');
  RoundFlow.schedule('outro', TIMING.crtOffMs, () => {
    showOutroStats();
    $('outro').classList.remove('hidden');
    playSelectedMusic(.7);
    exitFullscreen();
    updateUI();
  });
}

$('bPower').addEventListener('click', () => {
  SFX.button();
  exitGame();
});

$('bAgain').addEventListener('click', () => {
  SFX.init();
  enterFullscreen();
  if (Music.enabled) playSelectedMusic(.35);
  SFX.button();
  RoundFlow.cancelAll();
  resetRoundPresentation();
  coins = [];
  settled = [];
  pileH = [];
  rebuildPile();
  $('outro').classList.add('hidden');
  $('stage').classList.remove('crt-off');
  showIntro();
});

function refreshIntroSymbols() {
  $('introSyms').innerHTML = [ S.SNEAKER, S.DOLLAR, S.SEVEN, S.DIAMOND, S.WILD ].map((s, i) => `<img src="${SPRITES[s].sharp.toDataURL()}" alt="" style="animation-delay:${-i * .32}s">`).join('');
}

$('bLoad').disabled = true;

displayAssetsReady.then(() => {
  refreshSprites();
  refreshIntroSymbols();
  symbolsLoaded = true;
  updateUI();
  $('bLoad').disabled = false;
  showIntro();
}).catch(error => {
  $('introHint').textContent = 'Symbols could not load. Please reload.';
  console.error(error);
});

showIntro();

window.render_game_to_text = () => JSON.stringify({
  screen: !$('outro').classList.contains('hidden') ? 'game-over' : !$('intro').classList.contains('hidden') ? 'load-credits' : 'game',
  credits: game.credits,
  spinning: game.spinning,
  lever: {
    locked: game.spinning,
    atStop: lv.locked && lv.blocked && lv.phi >= LEVER_LOCK_ANGLE - .001,
    angle: lv.phi
  },
  music: Music.want,
  themeMode: themeMode,
  symbolsLoaded: symbolsLoaded,
  logo: {
    active: !!LogoPulse.target,
    track: LogoPulse.track,
    scale: LogoPulse.scale
  },
  ghettoSound: {
    playing: ghettoPlaying,
    status: ghettoStatus
  },
  winEffect: {
    kind: WinFX.kind,
    banknotes: WinFX.bills.length,
    goldSparks: WinFX.sparks.length,
    reducedMotion: WinFX.motion.matches
  },
  micDrop: {
    phase: MicDrop.phase,
    voicePlaying: !MicDrop.audio.paused
  },
  blockParty: {
    phase: BlockParty.phase,
    dropsLeft: game.bonus.remaining,
    sessionCash: game.bonus.totalWin,
    multiplier: FREE_MULT
  },
  streetTag: {
    active: StreetTag.active,
    label: StreetTag.active ? StreetTag.label : null,
    turbo: StreetTag.turbo
  },
  chainReaction: {
    grade: ChainReaction.grade,
    line: ChainReaction.line,
    cells: ChainReaction.cells
  },
  winningLine: game.present && !game.spinning && !game.off ? {
    index: game.present.lastIdx,
    count: game.present.wins.length,
    win: game.present.wins[Math.max(0, game.present.lastIdx)]
  } : null,
  coordinates: 'origin top left, x right, y down'
});

layout();

updateUI();

requestAnimationFrame(frame);
