/* ===================== LEVER ===================== */
const lv = {
  phi: 0,
  vel: 0,
  drag: false,
  startY: 0,
  y0: 0,
  moved: false,
  fired: false,
  locked: false,
  blocked: false,
  anim: null,
  springTimer: null,
  lastStep: 0
};

const L = 150, PIVOT = 198;
// Seven cabinet pixels of free play, then a rigid mechanical stop.
const LEVER_LOCK_ANGLE = Math.acos(1 - 7 / L);

function leverStop() {
  if (lv.blocked) return;
  lv.blocked = true;
  SFX.leverLock();
}

function setLever(phi) {
  const y = -Math.cos(phi) * L;
  $('leverRod').style.top = Math.min(PIVOT, PIVOT + y) + 'px';
  $('leverRod').style.height = Math.abs(y) + 'px';
  $('leverKnob').style.transform = `translate(-50%,-50%) translateY(${PIVOT + y}px) scale(${1 + .42 * Math.sin(Math.max(0, phi))})`;
  const step = Math.floor(phi / (Math.PI * .12));
  if (step > lv.lastStep && lv.drag && !lv.locked) SFX.tick(.8);
  lv.lastStep = step;
}

function leverSpring() {
  cancelAnimationFrame(lv.anim);
  let last = performance.now();
  const f = ts => {
    const dt = Math.min(.03, (ts - last) / 1000);
    last = ts;
    // Damped spring: w is angular frequency (rad/s), z the damping ratio.
    // The small negative limit permits a brief rebound past the resting stop.
    const w = 13, z = .42;
    lv.vel += (-w * w * lv.phi - 2 * z * w * lv.vel) * dt;
    lv.phi += lv.vel * dt;
    if (lv.phi < -.06) {
      lv.phi = -.06;
      lv.vel *= -.35;
    }
    setLever(lv.phi);
    if (Math.abs(lv.phi) > .002 || Math.abs(lv.vel) > .02) lv.anim = requestAnimationFrame(f); else {
      lv.phi = 0;
      setLever(0);
    }
  };
  lv.anim = requestAnimationFrame(f);
}

function leverFire() {
  if (lv.fired) return;
  if (lv.locked || game.spinning) {
    leverStop();
    return;
  }
  lv.fired = true;
  SFX.init();
  SFX.lever();
  if (!game.spinning) requestSpin();
}

function leverAuto(locked = game.spinning) {
  clearTimeout(lv.springTimer);
  cancelAnimationFrame(lv.anim);
  lv.fired = false;
  // Latch per gesture: finishing a spin must never turn a blocked pull into a bet.
  lv.locked = locked;
  lv.blocked = false;
  const start = lv.phi;
  const target = lv.locked ? LEVER_LOCK_ANGLE : Math.PI * .86;
  const t0 = performance.now();
  const f = ts => {
    if (!lv.locked && !lv.fired && game.spinning) lv.locked = true;
    const u = Math.min(1, (ts - t0) / (lv.locked ? 90 : 220));
    lv.phi = start + (target - start) * (1 - Math.pow(1 - u, 2));
    if (lv.locked) lv.phi = Math.min(LEVER_LOCK_ANGLE, lv.phi);
    setLever(lv.phi);
    if (u < 1) lv.anim = requestAnimationFrame(f); else {
      leverFire();
      lv.vel = 0;
      lv.springTimer = setTimeout(leverSpring, 90);
    }
  };
  lv.anim = requestAnimationFrame(f);
}

const knob = $('leverKnob');

knob.addEventListener('keydown', e => {
  if (e.code === 'Space' || e.code === 'Enter') {
    e.preventDefault();
    if (!e.repeat && !game.off && $('intro').classList.contains('hidden')) {
      SFX.init();
      leverAuto();
    }
  }
});

knob.addEventListener('pointerdown', e => {
  if (game.off || !$('intro').classList.contains('hidden') || e.button !== 0) return;
  SFX.init();
  clearTimeout(lv.springTimer);
  cancelAnimationFrame(lv.anim);
  lv.drag = true;
  lv.moved = false;
  lv.fired = false;
  lv.locked = game.spinning;
  lv.blocked = false;
  lv.startY = e.clientY;
  lv.y0 = -Math.cos(lv.phi) * L;
  knob.setPointerCapture(e.pointerId);
});

knob.addEventListener('pointermove', e => {
  if (!lv.drag) return;
  const dy = (e.clientY - lv.startY) / K;
  if (Math.abs(dy) > 4) lv.moved = true;
  lv.phi = Math.min(Math.PI * .9, Math.acos(Math.max(-1, Math.min(1, -(lv.y0 + dy) / L))));
  if (!lv.fired && game.spinning) lv.locked = true;
  if (lv.locked && lv.phi >= LEVER_LOCK_ANGLE) {
    lv.phi = LEVER_LOCK_ANGLE;
    leverStop();
  }
  setLever(lv.phi);
  if (lv.phi > Math.PI * .75) leverFire();
});

const leverUp = () => {
  if (!lv.drag) return;
  lv.drag = false;
  if (!lv.moved && !lv.locked) {
    leverAuto();
    return;
  }
  if (!lv.moved && lv.locked) {
    // A click gets the same short stop animation as a keyboard pull.
    leverAuto(true);
    return;
  }
  lv.vel = 0;
  leverSpring();
};

knob.addEventListener('pointerup', leverUp);

knob.addEventListener('pointercancel', () => {
  lv.drag = false;
  lv.vel = 0;
  leverSpring();
});

setLever(0);

/* ===================== CONTROLS ===================== */
function press(id, fn) {
  const b = $(id);
  b.addEventListener('click', () => {
    SFX.init();
    SFX.button();
    fn();
    updateUI();
  });
}

press('bSpin', requestSpin);

press('bBetDown', () => {
  game.betIdx = Math.max(0, game.betIdx - 1);
  setMsg(`Bet: ${fmt(totalBet())} (${lineBet()} per line)`);
});

press('bBetUp', () => {
  game.betIdx = Math.min(BETS.length - 1, game.betIdx + 1);
  setMsg(`Bet: ${fmt(totalBet())} (${lineBet()} per line)`);
});

press('bMax', () => {
  let i = BETS.length - 1;
  while (i > 0 && BETS[i] * LINES.length > game.credits) i--;
  game.betIdx = i;
  setMsg(`Max bet: ${fmt(totalBet())}`);
  if (!game.spinning && !game.roll) startSpin();
});

press('bAuto', () => {
  game.auto = !game.auto;
  if (game.auto && !game.spinning && !game.roll && !game.bonus.active) startSpin();
});

press('bTurbo', () => {
  game.turbo = !game.turbo;
});

let soundMode = 0;

try {
  soundMode = parseInt(localStorage.getItem('lucky7.sound'), 10) === 2 ? 2 : 0;
} catch (e) {}

function applySound() {
  Music.enabled = themeMode !== 0;
  SFX.setMuted(soundMode === 2);
  ReloadFX.setMuted(SFX.muted);
  Music.applyMute();
  if (SFX.muted) MicDrop.audio.pause();
  $('bSound').textContent = soundMode === 2 ? '🔇 FX' : '🔊 FX';
  $('bSound').setAttribute('aria-label', soundMode === 2 ? 'Turn on sound effects' : 'Turn off sound effects');
  $('bSound').setAttribute('aria-pressed', String(soundMode !== 2));
}

applySound();

const gameSoundButton = $('ghetto-sound').cloneNode(true);

gameSoundButton.id = 'ghetto-sound-game';

gameSoundButton.classList.add('game-sound');

$('bSound').insertAdjacentElement('afterend', gameSoundButton);

const ghettoButtons = [ $('ghetto-sound'), gameSoundButton, $('ghetto-sound-outro') ];

const THEME_LABELS = [ 'SOUND OFF', 'VOC ON', 'INST ON' ];

let ghettoPlaying = null, ghettoStatus = '';

function syncGhettoSound() {
  const track = selectedMusicTrack(), a = Music.els[track];
  const playing = !!(Music.enabled && a && !a.paused && !a.muted && !a.failed && a.readyState >= 2 && a.volume > .002);
  const status = themeMode === 0 ? 'HIT IT!' : a?.failed ? 'NO TRACK' : playing ? 'BASS IS ON' : a && !a.paused ? 'LOADING…' : 'TAP TO PLAY';
  ghettoPlaying = playing;
  for (const button of ghettoButtons) {
    button.dataset.playing = String(playing);
    button.dataset.mode = String(themeMode);
    button.setAttribute('aria-pressed', String(themeMode !== 0));
    button.setAttribute('aria-label', `RAP VIBES ${THEME_LABELS[themeMode]}. Next: ${THEME_LABELS[(themeMode + 1) % 3]}`);
    if (button.querySelector('.sound-action').textContent !== THEME_LABELS[themeMode]) button.querySelector('.sound-action').textContent = THEME_LABELS[themeMode];
  }
  if (status !== ghettoStatus) {
    ghettoStatus = status;
    for (const button of ghettoButtons) button.querySelector('.sound-status').textContent = status;
  }
}

for (const button of ghettoButtons) button.addEventListener('click', () => {
  SFX.init();
  themeMode = (themeMode + 1) % 3;
  try {
    localStorage.setItem('lucky7.theme', String(themeMode));
  } catch (e) {}
  applySound();
  playSelectedMusic(.35);
  syncGhettoSound();
  if (!$('intro').classList.contains('hidden')) {
    enterFullscreen();
    showIntro();
  }
});

syncGhettoSound();

press('bSound', () => {
  soundMode = soundMode === 2 ? 0 : 2;
  try {
    localStorage.setItem('lucky7.sound', String(soundMode));
  } catch (e) {}
  applySound();
  setMsg(soundMode === 2 ? 'Sound effects off' : 'Sound effects on');
});

press('bRefill', () => {
  game.credits += 1000;
  save();
  setMsg('Added 1,000 credits');
});

$('bCreditOff').addEventListener('click', () => $('bPower').click());

press('bInfo', () => {
  buildInfo();
  $('info').showModal();
});

$('bClose').addEventListener('click', () => $('info').close());

addEventListener('keydown', e => {
  if (e.target.closest?.('.ghetto-sound,#leverKnob,#bRefill,#bCreditOff') && (e.code === 'Space' || e.code === 'Enter')) return;
  if (game.off || $('info').open) return;
  if (e.code === 'Space' || e.code === 'Enter') {
    e.preventDefault();
    if (e.repeat) return;
    $('bSpin').classList.add('pressed');
    requestSpin();
    updateUI();
  }
  if (e.code === 'ArrowUp' || e.code === 'ArrowRight') {
    if (!$('bBetUp').disabled) $('bBetUp').click();
  }
  if (e.code === 'ArrowDown' || e.code === 'ArrowLeft') {
    if (!$('bBetDown').disabled) $('bBetDown').click();
  }
});

addEventListener('keyup', e => {
  if (e.code === 'Space' || e.code === 'Enter') $('bSpin').classList.remove('pressed');
});

function buildInfo() {
  const order = [ S.WILD, S.SEVEN, S.DIAMOND, S.BAR, S.DOLLAR, S.RING, S.GUN, S.CASH, S.SNEAKER ];
  $('payTable').innerHTML = order.map(s => `<div><img src="${SPRITES[s].sharp.toDataURL()}" alt=""><span><b>${NAMES[s]}</b><br>5× ${fmt(PAY[s][2] * lineBet())}<br>4× ${fmt(PAY[s][1] * lineBet())}<br>3× ${fmt(PAY[s][0] * lineBet())}</span></div>`).join('');
  $('scatterInfo').innerHTML = `<img src="${SPRITES[S.SCATTER].sharp.toDataURL()}" style="width:52px;vertical-align:middle;background:#f6f1e4;border-radius:6px;margin-right:8px">BONUS pays anywhere on the reels. 3× = ${fmt(SCATTER_PAY[3] * totalBet())} + ${FREE_SPINS[3]} free spins · 4× = ${fmt(SCATTER_PAY[4] * totalBet())} + ${FREE_SPINS[4]} free spins · 5× = ${fmt(SCATTER_PAY[5] * totalBet())} + ${FREE_SPINS[5]} free spins. In free spins all wins pay ×${FREE_MULT}.`;
  $('linesTable').innerHTML = LINES.map((ln, li) => `<div class="mini"><b>${li + 1}</b>${[ 0, 1, 2 ].map(r => [ 0, 1, 2, 3, 4 ].map(i => `<i style="${ln[i] === r ? `background:${LINE_COLORS[li]}` : ''}"></i>`).join('')).join('')}</div>`).join('');
}
