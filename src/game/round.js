/* ===================== ROUND FLOW ===================== */
let saved = 1000;

try {
  const v = parseInt(localStorage.getItem('lucky7.credits'), 10);
  if (v >= 0) saved = v;
} catch (e) {}

/**
 * Credits are the authoritative ledger. roll.cur is only a visual count-up.
 * Bonus state is orthogonal to spinning/roll: the last free spin remains active
 * with remaining=0 until its result is settled; pending is an unconsumed award.
 */
const game = {
  credits: saved,
  betIdx: 2,
  spinning: false,
  stops: null,
  grid: null,
  stopAt: [],
  stopIssued: [],
  bonus: {
    remaining: 0,
    active: false,
    totalWin: 0,
    pending: 0
  },
  auto: false,
  turbo: false,
  present: null,
  roll: null,
  lastSpinning: 0
};

// Derived phase avoids another mutable flag that could disagree with the ledger.
function roundState() {
  let phase = 'idle';
  if (game.cash) phase = 'cash-out';
  else if (game.off) phase = 'exiting';
  else if (game.spinning) phase = 'spinning';
  else if (game.roll) phase = 'counting-win';
  else if (game.bonus.pending) phase = 'bonus-awarded';
  else if (game.bonus.active) phase = 'free-spins';
  return {
    phase: phase,
    betLocked: game.spinning || game.bonus.active || game.bonus.remaining > 0
  };
}

function resetRoundPresentation() {
  hideBanner();
  WinFX.reset();
  StreetTag.reset();
  ChainReaction.reset();
  document.body.classList.remove('party');
}

const lineBet = () => BETS[game.betIdx], totalBet = () => lineBet() * LINES.length;

function save() {
  try {
    localStorage.setItem('lucky7.credits', String(game.credits));
  } catch (e) {}
}

function setMsg(s) {
  $('msg').textContent = s;
}

function fitText(el) {
  el.style.fontSize = '';
  const run = el.querySelector('.digit-run'), needed = run ? run.scrollWidth : el.scrollWidth;
  if (el.clientWidth > 0 && needed > el.clientWidth + 1) el.style.fontSize = parseFloat(getComputedStyle(el).fontSize) * el.clientWidth / needed * .96 + 'px';
}

function setDisplay(target, value) {
  const el = typeof target === 'string' ? $(target) : target, text = String(value);
  if (el.dataset.displayValue === text) return;
  el.dataset.displayValue = text;
  el.classList.add('number-display');
  let readable = el.querySelector('.digit-readable'), run = el.querySelector('.digit-run');
  if (!readable || !run) {
    readable = document.createElement('span');
    readable.className = 'digit-readable';
    run = document.createElement('span');
    run.className = 'digit-run';
    run.setAttribute('aria-hidden', 'true');
    el.replaceChildren(readable, run);
  }
  readable.textContent = text;
  run.textContent = text;
  fitText(el);
}

function fitDisplays() {
  document.querySelectorAll('.number-display').forEach(fitText);
}

function updateUI() {
  // The ledger already includes the full win; display only its counted portion.
  const pending = game.roll ? game.roll.to - game.roll.cur : 0;
  setDisplay('mCredits', fmt(game.credits - pending));
  BlockParty.sync();
  const inParty = BlockParty.phase !== 'idle' && !game.off;
  setDisplay('mBet', inParty ? fmt(game.bonus.remaining) : game.bonus.active ? 'FREE' : fmt(totalBet()));
  setDisplay('mWin', fmt(inParty ? Math.max(0, game.bonus.totalWin - pending) : game.roll ? game.roll.cur : game.present ? game.present.total : 0));
  const locked = roundState().betLocked;
  $('bBetDown').disabled = locked || game.betIdx === 0;
  $('bBetUp').disabled = locked || game.betIdx === BETS.length - 1;
  $('bMax').disabled = locked;
  $('bSpin').classList.toggle('stop', game.spinning);
  $('bSpin').querySelector('.spin-label').textContent = game.spinning ? 'STOP' : 'DROP IT';
  $('bSpin').querySelector('.spin-hint').textContent = game.spinning ? 'QUICK STOP' : 'SPIN';
  $('bSpin').setAttribute('aria-label', game.spinning ? 'Stop reels' : 'Drop it — spin reels');
  $('bAuto').classList.toggle('on', game.auto);
  $('bTurbo').classList.toggle('on', game.turbo);
  const needCredits = !game.off && !locked && !game.bonus.pending && !game.roll && game.credits < totalBet();
  $('creditOverlay').hidden = !needCredits;
  if (needCredits) {
    game.auto = false;
    $('bAuto').classList.remove('on');
  }
}

function requestSpin() {
  const { phase } = roundState();
  if (phase === 'exiting' || phase === 'cash-out') return;
  SFX.init();
  if (phase === 'spinning') {
    quickStop();
    return;
  }
  if (phase === 'counting-win') {
    finishRollup();
    return;
  }
  startSpin();
}

function startSpin() {
  if (game.off || game.spinning || game.roll) return;
  RoundFlow.cancel('round');
  const fromFree = game.bonus.remaining > 0;
  if (!fromFree) BlockParty.reset(); else BlockParty.enter();
  if (fromFree) {
    game.bonus.remaining--;
    game.bonus.active = true;
  } else {
    if (game.credits < totalBet()) {
      setMsg('Not enough credits. Lower your bet or add credits.');
      game.auto = false;
      updateUI();
      return;
    }
    game.credits -= totalBet();
    save();
  }
  RoundFlow.cancelAll();
  resetRoundPresentation();
  SFX.stopPayout();
  game.present = null;
  game.stops = reels.map(r => randInt(r.N));
  game.grid = gridFromStops(strips, game.stops);
  const t = now(), base = game.turbo ? .32 : .72, step = game.turbo ? .11 : .23;
  reels.forEach((r, i) => {
    r.antic = false;
    r.start(t + i * .045);
    game.stopAt[i] = t + base + i * step;
    game.stopIssued[i] = false;
  });
  game.spinning = true;
  SFX.motorStart();
  StreetTag.start(t);
  setMsg(game.bonus.active ? `BLOCK PARTY · ${game.bonus.remaining} DROPS LEFT · WINS ×${FREE_MULT}` : 'Good luck!');
  updateUI();
}

function quickStop() {
  const t = now();
  let k = 0;
  for (let i = 0; i < 5; i++) if (!game.stopIssued[i]) game.stopAt[i] = Math.min(game.stopAt[i], t + k++ * .07);
}

function schedule(t) {
  if (!game.spinning) return;
  for (let i = 0; i < 5; i++) {
    if (game.stopIssued[i]) continue;
    if (t >= game.stopAt[i] && reels[i].canStop()) {
      reels[i].stopAt(game.stops[i], t);
      game.stopIssued[i] = true;
    }
    break;
  }
  const n = reels.filter(r => r.state !== 'idle' && r.state !== 'bounce').length;
  if (n !== game.lastSpinning) {
    game.lastSpinning = n;
    SFX.motorLevel(.05 + n * .05);
  }
}

function onLand(i) {
  if (game.off) {
    if (i === 4) SFX.motorStop();
    return;
  }
  SFX.thunk(i);
  SFX.anticOff();
  reels[i].antic = false;
  const w = $('window');
  w.classList.remove('shake');
  void w.offsetWidth;
  w.classList.add('shake');
  let sc = 0;
  for (let j = 0; j <= i; j++) if (game.grid[j].includes(S.SCATTER)) sc++;
  if (game.grid[i].includes(S.SCATTER)) SFX.chime(sc);
  if (i === 4) {
    SFX.motorStop();
    return;
  }
  if (sc >= 2) {
    // Delay the remaining reels to build anticipation for a BONUS award.
    const t = now(), ext = game.turbo ? .9 : 1.7;
    for (let j = i + 1; j < 5; j++) game.stopAt[j] = Math.max(game.stopAt[j], t + ext * (j - i));
    reels[i + 1].antic = true;
    SFX.anticOn();
    setMsg(`${sc}× BONUS … one more!`);
  }
}

function onSettle() {
  if (!game.spinning || reels.some(r => r.state !== 'idle')) return;
  game.spinning = false;
  game.lastSpinning = -1;
  SFX.motorStop();
  SFX.anticOff();
  StreetTag.reset();
  const res = evaluate(game.grid, lineBet());
  const mult = game.bonus.active ? FREE_MULT : 1;
  res.wins.forEach(w => w.pay *= mult);
  res.total *= mult;
  if (game.bonus.active) game.bonus.totalWin += res.total;
  if (game.off) {
    // Exit during a spin still settles its win before cash-out, without a banner.
    game.credits += res.total;
    game.bonus.remaining += res.free;
    save();
    showOutroStats();
    updateUI();
    return;
  }
  game.bonus.pending = res.free;
  if (res.total > 0) presentWin(res); else {
    setMsg(game.bonus.active ? `BLOCK PARTY · ${game.bonus.remaining} DROPS LEFT` : 'No win. Try again!');
    afterRound();
  }
  updateUI();
}

function presentWin(res) {
  const t = now(), x = res.total / totalBet();
  const level = x >= 15 ? 3 : x >= 4 ? 2 : 1;
  const dur = level === 3 ? Math.min(7, 3.5 + x / 25) : level === 2 ? 2.2 : x >= 1 ? 1.1 : .6;
  game.present = {
    wins: res.wins,
    start: t,
    total: res.total,
    lastIdx: -1,
    chainGrade: level === 3 ? null : level === 2 ? 'DOPE' : 'FRESH'
  };
  const intro = level === 3 ? TIMING.micIntroSeconds : 0;
  game.roll = {
    to: res.total,
    cur: 0,
    start: t + intro,
    dur: dur,
    lastTick: 0,
    level: level
  };
  // Book exactly once, before any animation. Skipping a roll never books again.
  game.credits += res.total;
  save();
  SFX.startPayout(level, dur + intro);
  WinFX.start(level, dur + intro);
  if (level === 3) {
    document.body.classList.add('party');
    MicDrop.start(t);
  }
  setMsg(res.wins.length > 1 ? `${res.wins.length} WINS · ${fmt(res.total)} CREDITS` : describe(res.wins[0]));
}

function describe(w) {
  return w.line >= 0 ? `LINE ${w.line + 1}: ${w.count}× ${NAMES[w.sym]} = ${fmt(w.pay)}` : `${w.count}× BONUS = ${fmt(w.pay)}`;
}

function updateRoll(t) {
  const r = game.roll;
  if (!r) return;
  const u = Math.max(0, Math.min(1, (t - r.start) / r.dur));
  r.cur = Math.floor(r.to * u);
  if (r.level === 3 && t - r.lastTick > .09 && u < 1) {
    SFX.rollTick(u);
    r.lastTick = t;
  }
  if (r.level === 3) setDisplay('bAmount', fmt(r.cur));
  if (u >= 1) finishRollup();
}

function finishRollup() {
  const r = game.roll;
  if (!r) return;
  game.roll = null;
  MicDrop.finish();
  if (r.level === 3) {
    const presentation = game.present;
    setDisplay('bAmount', fmt(r.to));
    RoundFlow.schedule('win-tail', TIMING.winTailMs, () => {
      if (game.present !== presentation || game.spinning || game.off) return;
      // A bonus banner may have replaced BIG FLEX; its own timer owns dismissal.
      if ($('banner').classList.contains('flex-win')) hideBanner();
      WinFX.reset();
      document.body.classList.remove('party');
    });
  }
  SFX.stopPayout();
  updateUI();
  afterRound();
}

// Transfer the pending award once; retriggers retain the current session total.
function consumeFreeSpinAward() {
  const count = game.bonus.pending;
  const encore = game.bonus.active;
  game.bonus.pending = 0;
  if (!encore) game.bonus.totalWin = 0;
  game.bonus.remaining += count;
  game.bonus.active = true;
  return {
    count: count,
    encore: encore
  };
}

/**
 * Progress in priority order: new award/retrigger, remaining free spins,
 * bonus summary, then paid autoplay. Each branch owns the next 'round' timer;
 * manual spin or exit can cancel it without leaving a second queued round.
 */
function afterRound() {
  RoundFlow.cancel('round');
  if (game.bonus.pending) {
    const {count: count, encore: encore} = consumeFreeSpinAward();
    BlockParty.enter();
    RoundFlow.schedule('round', presentationDelay(game.present ? 900 : 300), () => {
      SFX.djTag();
      showBanner(encore ? 'ENCORE!' : 'BLOCK PARTY', `${encore ? '+' : ''}${count} FREE SPINS · WINS ×${FREE_MULT}`);
      setMsg(encore ? `ENCORE! +${count} DROPS` : `BLOCK PARTY · ${count} DROPS · WINS ×${FREE_MULT}`);
      updateUI();
      RoundFlow.schedule('round', TIMING.bonusBannerMs, () => {
        hideBanner();
        startSpin();
      });
    });
    return;
  }
  if (game.bonus.remaining > 0) {
    BlockParty.enter();
    RoundFlow.schedule('round', presentationDelay(game.present ? 1400 : 700), startSpin);
    return;
  }
  if (game.bonus.active) {
    game.bonus.active = false;
    const totalWin = game.bonus.totalWin;
    BlockParty.phase = 'complete';
    BlockParty.sync();
    RoundFlow.schedule('round', presentationDelay(900), () => {
      showBanner('SESSION COMPLETE', fmt(totalWin) + ' CREDITS');
      SFX.djTag();
      setMsg(`SESSION CASH · ${fmt(totalWin)} CREDITS`);
      updateUI();
      RoundFlow.schedule('round', TIMING.bonusSummaryMs, () => {
        hideBanner();
        BlockParty.reset();
        updateUI();
        if (game.auto) startSpin();
      });
    });
    return;
  }
  if (game.auto) RoundFlow.schedule('round', presentationDelay(game.present ? 1300 : 450), () => {
    if (!game.auto) return;
    if (game.credits < totalBet()) {
      game.auto = false;
      updateUI();
      setMsg('Auto stopped. Not enough credits.');
    } else startSpin();
  });
}

const LINE_WIN_SECONDS = TIMING.lineWinSeconds;

// Show each paid line once before automatic progression. Manual spins may skip.
function presentationDelay(baseDelayMs) {
  if (!game.present) return baseDelayMs;
  const completeAtSeconds = game.present.start + game.present.wins.length * LINE_WIN_SECONDS;
  return Math.max(baseDelayMs, (completeAtSeconds - now()) * 1000);
}

function showBanner(title, amount) {
  const flex = title === 'BIG FLEX' || title === 'MIC DROP', block = [ 'BLOCK PARTY', 'ENCORE!', 'SESSION COMPLETE' ].includes(title);
  if (!flex) MicDrop.reset();
  $('banner').classList.toggle('flex-win', flex);
  $('banner').classList.toggle('block-banner', block);
  $('bKicker').textContent = block ? title === 'SESSION COMPLETE' ? 'TOTAL SESSION CASH' : 'BRONX AFTER DARK · M24' : 'M24 · RUN THIS BLOCK';
  $('bTitle').textContent = title;
  setDisplay('bAmount', amount);
  $('banner').classList.add('show');
}

function hideBanner() {
  MicDrop.reset();
  $('banner').classList.remove('show', 'flex-win', 'block-banner');
}

function highlight(t) {
  const p = game.present;
  if (!p || game.spinning || game.off || $('banner').classList.contains('show') && !$('banner').classList.contains('flex-win')) {
    $('winDetail').hidden = true;
    ChainReaction.reset();
    return null;
  }
  const e = Math.max(0, t - p.start), n = p.wins.length, idx = Math.floor(e / LINE_WIN_SECONDS) % n;
  const list = [ p.wins[idx] ], age = n === 1 ? e : e % LINE_WIN_SECONDS, w = list[0];
  if (idx !== p.lastIdx) {
    p.lastIdx = idx;
    setMsg(describe(w));
    $('winCaption').textContent = (w.line >= 0 ? `LINE ${w.line + 1}` : 'BONUS') + ` · ${w.count}× ${NAMES[w.sym]} · ${idx + 1}/${n}`;
    setDisplay('lineAmount', fmt(w.pay));
  }
  $('winDetail').hidden = false;
  if (p.chainGrade && w.line >= 0) ChainReaction.show(w, p.chainGrade); else ChainReaction.reset();
  const set = new Set;
  list.forEach(w => w.cells.forEach(([i, r]) => set.add(i * 3 + r)));
  return {
    list: list,
    set: set,
    age: age
  };
}
