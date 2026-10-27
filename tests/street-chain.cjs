const { gameUrl, planOutcome } = require('./helpers/game.cjs');

const {chromium: chromium, firefox: firefox, webkit: webkit} = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');

async function snapshot(page, file) {
  await page.evaluate(() => {
    __freezeFrame = true;
    for (const a of StreetTag.animations) {
      a.pause();
      a.currentTime = Number(a.effect.getTiming().duration) * .35;
    }
  });
  await page.waitForTimeout(60);
  await page.screenshot({
    path: `output/street-chain/${file}.png`
  });
  await page.evaluate(() => {
    __freezeFrame = false;
    for (const a of StreetTag.animations) a.play();
    if (__pendingFrame) {
      requestAnimationFrame(__pendingFrame);
      __pendingFrame = null;
    }
  });
}

async function land(page, kind, shot) {
  const plan = await planOutcome(page, {
    kind: kind,
    seed: 12781,
    freeSpins: 8
  });
  await page.locator('#bSpin').click();
  assert.equal(await page.evaluate(() => StreetTag.serial), plan.serial + 1);
  assert.equal(await page.evaluate(() => StreetTag.active), true);
  assert.equal(await page.evaluate(() => StreetTag.label), [ 'DROP THAT!', 'BRONX STYLE', 'M24 IN THE HOUSE' ][plan.serial % 3]);
  if (await page.evaluate(() => game.turbo)) {
    assert.equal(await page.locator('#streetTag').isHidden(), true);
    assert.equal(await page.evaluate(() => StreetTag.animations.length), await page.evaluate(() => WinFX.motion.matches ? 0 : 1));
  }
  if (shot) await snapshot(page, shot);
  await page.evaluate(stops => {
    game.stops = stops;
    game.grid = gridFromStops(strips, stops);
    quickStop();
  }, plan.stops);
  await page.waitForFunction(() => !game.spinning);
  assert.equal(await page.evaluate(() => game.credits), plan.before - plan.bet + plan.total);
  return plan;
}

async function finish(page) {
  await page.evaluate(() => {
    if (game.roll) finishRollup();
    RoundFlow.cancel('round');
  });
}

(async () => {
  fs.mkdirSync('output/street-chain', {
    recursive: true
  });
  const engineName = process.env.STREET_BROWSER || 'chromium', engine = {
    chromium: chromium,
    firefox: firefox,
    webkit: webkit
  }[engineName], browser = await engine.launch();
  const sizes = engineName === 'chromium' ? [ [ 'desktop', 1280, 900 ], [ 'portrait', 390, 844 ], [ 'small', 320, 568 ], [ 'landscape', 673, 280 ] ] : [ [ 'small', 320, 568 ] ];
  try {
    for (const [name, width, height] of sizes) {
      const page = await browser.newPage({
        viewport: {
          width: width,
          height: height
        }
      }), errors = [];
      page.setDefaultTimeout(20000);
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => {
        localStorage.setItem('lucky7.credits', '100000');
        localStorage.setItem('lucky7.sound', '0');
        Element.prototype.requestFullscreen = () => Promise.resolve();
        const raf = requestAnimationFrame.bind(window);
        window.__freezeFrame = false;
        window.__pendingFrame = null;
        window.requestAnimationFrame = callback => raf(t => {
          if (__freezeFrame) {
            __pendingFrame = callback;
            return;
          }
          callback(t);
        });
      });
      await page.goto(gameUrl);
      await page.waitForFunction(() => symbolsLoaded);
      await page.locator('#bLoad').click();
      await page.evaluate(() => {
        window.__scratches = 0;
        window.__scratchCalls = 0;
        const noise = SFX.noise, scratch = SFX.streetScratch;
        SFX.streetScratch = function() {
          __scratchCalls++;
          return scratch.call(this);
        };
        SFX.noise = function(...args) {
          if (args[2] === .065) __scratches++;
          return noise.apply(this, args);
        };
      });
      const prefix = `${engineName}-${name}`;
      const fresh = await land(page, 'fresh', `${prefix}-street`);
      await page.waitForFunction(() => ChainReaction.grade === 'FRESH');
      assert.equal(await page.evaluate(() => __scratchCalls), 1);
      assert.equal(await page.evaluate(() => __scratches), await page.evaluate(() => SFX.ctx ? 1 : 0));
      assert.equal(await page.evaluate(() => StreetTag.active), false);
      assert.deepEqual(await page.evaluate(() => ChainReaction.cells), fresh.result.wins[0].cells);
      await snapshot(page, `${prefix}-fresh`);
      await finish(page);
      await land(page, 'dope');
      await page.waitForFunction(() => ChainReaction.grade === 'DOPE');
      await snapshot(page, `${prefix}-dope`);
      await finish(page);
      const multi = await land(page, 'multi');
      await finish(page);
      for (let idx = 0; idx < multi.result.wins.length; idx++) {
        await page.evaluate(idx => {
          game.present.start = now() - idx * LINE_WIN_SECONDS - .8;
        }, idx);
        await page.waitForFunction(idx => game.present.lastIdx === idx, idx);
        assert.deepEqual(await page.evaluate(() => ChainReaction.cells), multi.result.wins[idx].cells);
        assert.equal(await page.evaluate(() => ChainReaction.line), multi.result.wins[idx].line);
      }
      assert(await page.evaluate(() => ChainReaction.cache.size <= 3));
      const compact = width > height && height <= 420;
      assert.equal(await page.locator('#chainMedallion').isVisible(), !compact);
      if (compact) assert.notEqual(await page.locator('#msg').evaluate(el => getComputedStyle(el, '::before').display), 'none');
      // Mute prevents the scratch source; reduced motion keeps a static stamp and chains.
      await page.locator('#bSound').click();
      const scratches = await page.evaluate(() => __scratches);
      await page.emulateMedia({
        reducedMotion: 'reduce'
      });
      await land(page, 'fresh', `${prefix}-reduced-street`);
      assert.equal(await page.evaluate(() => __scratches), scratches);
      assert.equal(await page.evaluate(() => StreetTag.animations.length), 0);
      await page.waitForFunction(() => ChainReaction.grade === 'FRESH');
      await snapshot(page, `${prefix}-reduced-chain`);
      await finish(page);
      // Turbo uses only the frame trace, no stamp or repeated scratch.
      await page.emulateMedia({
        reducedMotion: 'no-preference'
      });
      await page.locator('#bTurbo').click();
      await land(page, 'none', `${prefix}-turbo`);
      assert.equal(await page.locator('#streetTag').isHidden(), true);
      assert.equal(await page.evaluate(() => ChainReaction.grade), null);
      assert.equal(await page.evaluate(() => __scratches), scratches);
      await page.emulateMedia({
        reducedMotion: 'no-preference'
      });
      await page.locator('#bTurbo').click();
      await land(page, 'big');
      assert.equal(await page.evaluate(() => ChainReaction.grade), null);
      await finish(page);
      await land(page, 'bonus');
      await page.evaluate(() => {
        game.present.start = now() - game.present.wins.length * LINE_WIN_SECONDS;
        if (game.roll) finishRollup();
      });
      await page.waitForFunction(() => $('bTitle').textContent === 'BLOCK PARTY');
      assert.equal(await page.evaluate(() => ChainReaction.grade), null);
      await page.evaluate(() => RoundFlow.cancel('round'));
      const freeBefore = await page.evaluate(() => game.bonus.remaining);
      assert(freeBefore >= 8);
      await land(page, 'fresh');
      await page.waitForFunction(() => ChainReaction.grade === 'FRESH');
      assert.equal(await page.evaluate(() => game.bonus.remaining), freeBefore - 1);
      await finish(page);
      const state = JSON.parse(await page.evaluate(() => render_game_to_text()));
      assert.equal(state.chainReaction.grade, 'FRESH');
      await page.locator('#bPower').click();
      assert.equal(await page.evaluate(() => StreetTag.active), false);
      assert.equal(await page.evaluate(() => ChainReaction.grade), null);
      assert.equal(await page.locator('#chainMedallion').isHidden(), true);
      assert.deepEqual(errors, []);
      console.log(`${prefix}: real spins, stamps/scratch, FRESH/DOPE + paid cells, line rotation, turbo/mute/reduced motion, BIG FLEX, bonus/free spin, credits and exit OK`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
