const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { gameUrl, planOutcome } = require('./helpers/game.cjs');

(async () => {
  const browser = await chromium.launch();
  fs.mkdirSync('output/lever-lock', { recursive: true });
  try {
    for (const [name, width, height, touch] of [
      ['desktop', 1280, 900, false], ['touch', 844, 390, true]
    ]) {
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => {
        Element.prototype.requestFullscreen = () => Promise.resolve();
      });
      await page.goto(gameUrl);
      await page.waitForFunction(() => symbolsLoaded);
      await page.locator('#bLoad').click();
      await page.evaluate(() => {
        window.__locks = 0;
        window.__pulls = 0;
        const lock = SFX.leverLock.bind(SFX), pull = SFX.lever.bind(SFX);
        SFX.leverLock = () => { __locks++; lock(); };
        SFX.lever = () => { __pulls++; pull(); };
      });
      const plan = await planOutcome(page, { kind: 'none', seed: 847 });
      const center = async () => {
        const b = await page.locator('#leverKnob').boundingBox();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      };
      // A normal pull starts exactly one real round and returns freely.
      await page.locator('#leverKnob').click();
      await page.waitForFunction(() => game.spinning);
      await page.evaluate(stops => {
        game.stops = stops;
        game.grid = gridFromStops(strips, stops);
        game.stopAt.fill(Infinity); // Keep the real reels running during input checks.
      }, plan.stops);
      await page.waitForFunction(() => lv.phi === 0);
      assert.equal(await page.evaluate(() => __pulls), 1);
      assert.equal(await page.evaluate(() => __locks), 0);
      const credits = await page.evaluate(() => game.credits);
      const initial = await center();
      const cdp = touch ? await page.context().newCDPSession(page) : null;
      const input = async (type, y = initial.y) => {
        if (touch) await cdp.send('Input.dispatchTouchEvent', {
          type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x: initial.x, y }]
        });
        else if (type === 'touchStart') { await page.mouse.move(initial.x, y); await page.mouse.down(); }
        else if (type === 'touchMove') await page.mouse.move(initial.x, y);
        else await page.mouse.up();
      };
      await input('touchStart');
      await input('touchMove', initial.y + 80);
      assert.equal(await page.evaluate(() => lv.phi), await page.evaluate(() => LEVER_LOCK_ANGLE));
      const atStop = await center(), scale = await page.evaluate(() => K);
      assert(Math.abs(atStop.y - initial.y - 7 * scale) < 1);
      await input('touchMove', initial.y + 110);
      assert.equal(await page.evaluate(() => __locks), 1);
      assert.equal(await page.evaluate(() => __pulls), 1);
      assert.equal(await page.evaluate(() => game.credits), credits);
      assert(await page.evaluate(() => game.stopAt.every(t => t === Infinity)));
      assert.equal(JSON.parse(await page.evaluate(() => render_game_to_text())).lever.atStop, true);
      await page.screenshot({ path: `output/lever-lock/${name}-blocked.png` });
      await input('touchEnd');
      await page.waitForFunction(() => lv.phi === 0);
      // Click/tap and keyboard share the same stop; held key repeats do not rattle.
      if (touch) await page.locator('#leverKnob').tap();
      else await page.locator('#leverKnob').click();
      await page.waitForFunction(() => __locks === 2 && lv.phi === 0);
      await page.locator('#leverKnob').focus();
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      await page.keyboard.up('Enter');
      await page.waitForFunction(() => __locks === 3 && lv.phi === 0);
      await page.locator('#bSound').click();
      assert.equal(await page.evaluate(() => SFX.muted), true);
      await page.locator('#leverKnob').press('Space');
      await page.waitForFunction(() => __locks === 4 && lv.phi === 0);
      assert(await page.evaluate(() => SFX.out.gain.value < .001));
      if (touch) {
        const cancelAt = await center();
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [cancelAt] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
        await page.waitForTimeout(300);
        assert.equal(await page.evaluate(() => __locks), 4);
        assert.equal(await page.evaluate(() => lv.drag), false);
      }
      // Hold at the stop while the real round ends: no delayed bet on release.
      const next = await center();
      await page.mouse.move(next.x, next.y);
      await page.mouse.down();
      await page.mouse.move(next.x, next.y + 80);
      await page.evaluate(() => quickStop());
      await page.waitForFunction(() => !game.spinning);
      await page.mouse.move(next.x, next.y + 100);
      await page.mouse.up();
      await page.waitForFunction(() => lv.phi === 0);
      assert.equal(await page.evaluate(() => game.credits), credits);
      assert.equal(await page.evaluate(() => game.spinning), false);
      // A fresh gesture after completion works again; STOP still quick-stops.
      const free = await center(), locksBefore = await page.evaluate(() => __locks);
      await page.mouse.move(free.x, free.y);
      await page.mouse.down();
      await page.mouse.move(free.x, free.y + 270 * scale);
      await page.waitForFunction(() => game.spinning);
      await page.mouse.move(free.x, free.y + 280 * scale);
      assert.equal(await page.evaluate(() => __locks), locksBefore);
      assert.equal(await page.evaluate(() => __pulls), 2);
      await page.mouse.up();
      assert.equal(await page.evaluate(() => game.credits), credits - plan.bet);
      await page.locator('#bSpin').click();
      await page.waitForFunction(() => !game.spinning);
      assert.deepEqual(errors, []);
      console.log(`${name}: free pull, 7px stop, one clack, mute, return, no queued spin and STOP OK`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
