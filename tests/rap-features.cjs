const { gameUrl, planOutcome } = require('./helpers/game.cjs');

const {chromium: chromium, firefox: firefox, webkit: webkit} = require('playwright');

const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');

async function land(page, kind) {
  const planned = await planOutcome(page, {
    kind: kind,
    seed: 17269,
    freeSpins: 8
  });
  await page.locator('#bSpin').click();
  await page.evaluate(stops => {
    game.stops = stops;
    game.grid = gridFromStops(strips, stops);
    quickStop();
  }, planned.stops);
  await page.waitForFunction(() => !game.spinning, null, {
    timeout: 20000
  }).catch(async error => {
    console.error('Unsettled test spin', kind, await page.evaluate(() => ({
      state: JSON.parse(render_game_to_text()),
      reels: reels.map(r => ({
        state: r.state,
        pos: r.pos,
        vel: r.vel
      })),
      stopIssued: game.stopIssued
    })));
    throw error;
  });
  assert.equal(await page.evaluate(() => game.credits), planned.before - planned.bet + planned.total, 'exactly one credit/debit');
  return planned;
}

async function endRoll(page) {
  await page.evaluate(() => {
    if (game.present) game.present.start = now() - game.present.wins.length * LINE_WIN_SECONDS;
    if (game.roll) finishRollup();
  });
}

(async () => {
  fs.mkdirSync('output/rap-features', {
    recursive: true
  });
  const engines = process.env.RAP_ALL_BROWSERS ? [ [ 'chromium', chromium ], [ 'firefox', firefox ], [ 'webkit', webkit ] ] : [ [ 'chromium', chromium ] ];
  for (const [engineName, engine] of engines) {
    if (process.env.RAP_BROWSER && process.env.RAP_BROWSER !== engineName) continue;
    const browser = await engine.launch();
    try {
      for (const [name, width, height] of [ [ 'desktop', 1280, 900 ], [ 'portrait', 390, 844 ], [ 'small', 320, 568 ], [ 'landscape', 673, 280 ] ]) {
        if (process.env.RAP_LAYOUT && process.env.RAP_LAYOUT !== name) continue;
        const page = await browser.newPage({
          viewport: {
            width: width,
            height: height
          }
        }), errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.setDefaultTimeout(20000);
        await page.addInitScript(() => {
          localStorage.setItem('lucky7.credits', '100000');
          localStorage.setItem('lucky7.sound', '0');
          Element.prototype.requestFullscreen = () => Promise.resolve();
        });
        await page.goto(gameUrl);
        await page.waitForFunction(() => symbolsLoaded);
        await page.locator('#bLoad').click();
        await page.evaluate(() => {
          window.__tagStarts = 0;
          MicDrop.audio.addEventListener('play', () => __tagStarts++);
        });
        const first = await land(page, 'big');
        assert.equal(await page.locator('#bTitle').textContent(), 'MIC DROP');
        assert.equal(await page.evaluate(() => game.roll.cur), 0);
        // Observe the actual audio start rather than polling a sub-second visual
        // phase that can already be over after a busy browser/CI round trip.
        await page.waitForFunction(() => __tagStarts === 1);
        await page.screenshot({
          path: `output/rap-features/${engineName}-${name}-mic-drop.png`
        });
        await page.waitForFunction(() => MicDrop.audio.currentTime > .05);
        assert.equal(await page.evaluate(() => __tagStarts), 1);
        await page.waitForFunction(() => MicDrop.phase === 'flex');
        assert.equal(await page.locator('#bTitle').textContent(), 'BIG FLEX');
        await page.screenshot({
          path: `output/rap-features/${engineName}-${name}-big-flex.png`
        });
        await page.locator('#window').click({
          position: {
            x: 30,
            y: 30
          }
        });
        assert.equal(await page.evaluate(() => game.roll), null);
        assert.equal(await page.evaluate(() => game.credits), first.before - first.bet + first.total);
        assert.equal(await page.evaluate(() => MicDrop.audio.paused), true);
        await land(page, 'big');
        await page.waitForFunction(() => MicDrop.audio.currentTime > .05);
        await page.locator('#bSound').click();
        assert.equal(await page.evaluate(() => MicDrop.audio.paused), true);
        await endRoll(page);
        await page.emulateMedia({
          reducedMotion: 'reduce'
        });
        const starts = await page.evaluate(() => __tagStarts);
        await land(page, 'big');
        await page.waitForTimeout(650);
        assert.equal(await page.evaluate(() => __tagStarts), starts);
        assert.equal(await page.locator('.drop-mic').evaluate(el => getComputedStyle(el).animationName), 'none');
        assert.equal(await page.evaluate(() => WinFX.bills.length + WinFX.sparks.length), 0);
        await endRoll(page);
        await page.emulateMedia({
          reducedMotion: 'no-preference'
        });
        await page.evaluate(() => {
          themeMode = 2;
          applySound();
          playSelectedMusic(.1);
        });
        const bonus = await land(page, 'bonus');
        await endRoll(page);
        await page.waitForFunction(() => $('bTitle').textContent === 'BLOCK PARTY');
        await page.waitForTimeout(400);
        assert.equal(await page.evaluate(() => game.bonus.remaining), bonus.free);
        assert.equal(await page.locator('#betLabel').textContent(), 'DROPS LEFT');
        assert.equal(await page.locator('#winLabel').textContent(), 'SESSION CASH');
        assert(await page.locator('#winLabel').evaluate(el => el.scrollWidth <= el.clientWidth), 'session label fits');
        await page.screenshot({
          path: `output/rap-features/${engineName}-${name}-block-party.png`
        });
        await page.evaluate(() => RoundFlow.cancel('round'));
        const encore = await land(page, 'bonus');
        await endRoll(page);
        await page.waitForFunction(() => $('bTitle').textContent === 'ENCORE!');
        await page.waitForTimeout(400);
        assert.equal(await page.evaluate(() => game.bonus.remaining), bonus.free - 1 + encore.free);
        assert.equal(await page.evaluate(() => game.bonus.totalWin), encore.total, 'session tracks multiplied wins once');
        assert.equal(await page.evaluate(() => themeMode), 2);
        assert.equal(await page.evaluate(() => Music.want), 'loop');
        await page.screenshot({
          path: `output/rap-features/${engineName}-${name}-encore.png`
        });
        // Play every awarded spin with deterministic losing stops; preserve the actual count.
        const drops = await page.evaluate(() => game.bonus.remaining);
        console.log(`${engineName}/${name}: MIC DROP, sound, reduced motion and ENCORE passed; playing ${drops} drops`);
        for (let i = 0; i < drops; i++) {
          await page.evaluate(() => RoundFlow.cancel('round'));
          await land(page, 'none');
        }
        await page.waitForFunction(() => $('bTitle').textContent === 'SESSION COMPLETE');
        await page.waitForTimeout(400);
        assert.equal(await page.evaluate(() => game.bonus.totalWin), encore.total);
        assert.equal(await page.locator('#mWin .digit-readable').textContent(), encore.total.toLocaleString('en-US'));
        await page.screenshot({
          path: `output/rap-features/${engineName}-${name}-complete.png`
        });
        const state = JSON.parse(await page.evaluate(() => render_game_to_text()));
        assert.equal(state.blockParty.phase, 'complete');
        await page.waitForFunction(() => BlockParty.phase === 'idle');
        assert.equal(await page.locator('#betLabel').textContent(), 'BET');
        assert.equal(await page.locator('#winLabel').textContent(), 'WIN');
        assert.equal(await page.locator('#blockStatus').isHidden(), true);
        await land(page, 'bonus');
        await endRoll(page);
        await page.waitForFunction(() => BlockParty.phase === 'active');
        await page.locator('#bPower').click();
        assert.equal(await page.evaluate(() => BlockParty.phase), 'idle');
        assert.equal(await page.evaluate(() => document.body.classList.contains('block-party')), false);
        assert.equal(await page.evaluate(() => MicDrop.phase), 'idle');
        assert.deepEqual(errors, []);
        console.log(`${engineName}/${name}: mic/tag/skip/mute/reduced-motion, real bonus + encore + all ${drops} drops + summary, music, credits and exit OK`);
        await page.close();
      }
    } finally {
      await browser.close();
    }
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
