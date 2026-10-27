const { gameUrl, planOutcome } = require('./helpers/game.cjs');

const {chromium: chromium} = require('playwright');

const assert = require('node:assert/strict');

const fs = require('node:fs');

const path = require('node:path');

async function spinWin(page, big) {
  const planned = await planOutcome(page, {
    kind: big ? 'big' : 'fresh',
    seed: 89124
  });
  await page.locator('#bSpin').click();
  assert.equal(await page.evaluate(() => WinFX.kind), null, 'New spin clears celebration');
  await page.evaluate(stops => {
    game.stops = stops;
    game.grid = gridFromStops(strips, stops);
    quickStop();
  }, planned.stops);
  await page.waitForFunction(() => !game.spinning && !!game.roll);
  if (big) await page.evaluate(() => {
    game.roll.dur = 60;
    WinFX.emitUntil = now() + 60;
    WinFX.until = now() + 61.6;
  });
  assert.equal(await page.evaluate(() => game.credits), planned.credits - planned.bet + planned.total, 'Credit exactly once');
  return planned;
}

(async () => {
  fs.mkdirSync('output/win-effects', {
    recursive: true
  });
  const browser = await chromium.launch();
  try {
    for (const [name, width, height] of [ [ 'desktop', 1280, 900 ], [ 'portrait', 390, 844 ], [ 'landscape', 673, 280 ] ]) {
      const context = await browser.newContext({
        viewport: {
          width: width,
          height: height
        }
      }), page = await context.newPage(), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => localStorage.setItem('lucky7.sound', '1'));
      await page.goto(gameUrl);
      await page.waitForFunction(() => symbolsLoaded);
      await page.locator('#bLoad').click();
      await page.waitForTimeout(550);
      await page.evaluate(() => {
        window.__bass = [];
        const original = SFX.winBass;
        SFX.winBass = function(...args) {
          __bass.push(args[2]);
          return original.apply(this, args);
        };
      });
      await spinWin(page, false);
      assert.equal(await page.evaluate(() => WinFX.kind), 'bass');
      assert.equal(await page.evaluate(() => __bass.length), 1);
      assert.equal(await page.evaluate(() => WinFX.bills.length + WinFX.sparks.length), 0);
      await page.screenshot({
        path: `output/win-effects/${name}-small.png`
      });
      const credited = await page.evaluate(() => game.credits);
      await page.evaluate(() => {
        if (game.roll) finishRollup();
      });
      assert.equal(await page.evaluate(() => game.credits), credited);
      await spinWin(page, true);
      await page.waitForFunction(() => MicDrop.phase === 'flex');
      assert.equal(await page.locator('#bTitle').textContent(), 'BIG FLEX');
      assert.equal(await page.evaluate(() => WinFX.kind), 'big-flex');
      assert.equal(await page.evaluate(() => __bass.length), 4, 'one small kick plus three big kicks');
      await page.waitForFunction(() => WinFX.bills.some(b => b.age > .65) && WinFX.sparks.length > 0, {}, {
        timeout: 10000
      });
      assert(await page.evaluate(() => WinFX.bills.length > 0 && WinFX.sparks.length > 0));
      assert(await page.evaluate(() => WinFX.bills.some(b => b.age > .4)));
      await page.screenshot({
        path: `output/win-effects/${name}-big-flex.png`
      });
      const state = JSON.parse(await page.evaluate(() => render_game_to_text()));
      assert.equal(state.winEffect.kind, 'big-flex');
      await page.emulateMedia({
        reducedMotion: 'reduce'
      });
      await page.waitForFunction(() => WinFX.motion.matches && WinFX.bills.length + WinFX.sparks.length === 0);
      assert.equal(await page.evaluate(() => WinFX.bills.length + WinFX.sparks.length), 0);
      assert.equal(await page.locator('#bTitle').evaluate(el => getComputedStyle(el).animationName), 'none');
      assert(await page.locator('#banner').evaluate(el => el.classList.contains('show')));
      await page.screenshot({
        path: `output/win-effects/${name}-reduced.png`
      });
      if (name === 'desktop') {
        await page.evaluate(() => {
          game.roll.start -= game.roll.dur;
        });
        await page.waitForFunction(() => !game.roll);
        await page.evaluate(() => showBanner('8 FREE SPINS', 'WINS ×2'));
        await page.waitForTimeout(1750);
        assert.equal(await page.locator('#bTitle').textContent(), '8 FREE SPINS');
        assert(await page.locator('#banner').evaluate(el => el.classList.contains('show')), 'Old win timeout must preserve a new bonus banner');
      } else await page.locator('#bSpin').click();
      await spinWin(page, false);
      await page.evaluate(() => {
        if (game.roll) finishRollup();
      });
      await page.evaluate(() => {
        soundMode = 2;
        applySound();
        __bass = [];
      });
      await spinWin(page, true);
      assert.equal(await page.evaluate(() => __bass.length), 0, 'Muted win emits no bass');
      assert.equal(await page.evaluate(() => WinFX.bills.length + WinFX.sparks.length), 0, 'Reduced-motion big win has no particles');
      await page.locator('#bPower').click();
      assert.equal(await page.evaluate(() => WinFX.kind), null);
      await page.waitForFunction(() => !!game.cash || !document.getElementById('outro').classList.contains('hidden'));
      await page.evaluate(() => {
        if (game.cash) game.cash.start -= game.cash.dur;
      });
      await page.waitForFunction(() => !document.getElementById('outro').classList.contains('hidden'));
      assert.equal(await page.evaluate(() => WinFX.kind), null);
      assert.deepEqual(errors, []);
      console.log(name + ': real small/big wins, bass, money/sparks, credits, skip, mute, reduced motion and exit OK');
      await context.close();
    }
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
