const { gameUrl } = require('./helpers/game.cjs');

const {chromium: chromium, firefox: firefox, webkit: webkit} = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs');

(async () => {
  fs.mkdirSync('output/credit-overlay', {
    recursive: true
  });
  const engine = process.env.SLOT_BROWSER || 'chromium', browser = await {
    chromium: chromium,
    firefox: firefox,
    webkit: webkit
  }[engine].launch();
  try {
    for (const [name, width, height] of [ [ 'desktop', 1280, 900 ], [ 'portrait', 390, 844 ], [ 'small', 320, 568 ], [ 'landscape', 673, 280 ], [ 'short', 637, 234 ] ]) {
      const page = await browser.newPage({
        viewport: {
          width: width,
          height: height
        }
      }), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => {
        Element.prototype.requestFullscreen = () => Promise.resolve();
        localStorage.setItem('lucky7.sound', '2');
      });
      await page.goto(gameUrl);
      await page.waitForFunction(() => symbolsLoaded);
      await page.locator('#bLoad').click();
      await page.waitForTimeout(550);
      assert(await page.locator('.m24-crest').evaluate(el => {
        const r = el.getBoundingClientRect(), m = document.querySelector('.marquee').getBoundingClientRect(), t = document.querySelector('.marquee .title-face').getBoundingClientRect();
        return r.height > m.height && r.bottom > m.bottom && r.left > t.right;
      }), 'Larger badge overlaps header edge but leaves text clear');
      const before = await page.locator('#stage').evaluate(el => el.getBoundingClientRect().height);
      await page.evaluate(() => {
        game.credits = totalBet();
        updateUI();
      });
      await page.locator('#bSpin').click();
      await page.evaluate(() => {
        const rng = mulberry32(49);
        let stops;
        do {
          stops = strips.map(st => Math.floor(rng() * st.length));
        } while (evaluate(gridFromStops(strips, stops), lineBet()).total);
        game.stops = stops;
        game.grid = gridFromStops(strips, stops);
        quickStop();
      });
      await page.waitForFunction(() => !game.spinning && !$('creditOverlay').hidden);
      assert.equal(await page.evaluate(() => game.credits), 0);
      assert(Math.abs(await page.locator('#stage').evaluate(el => el.getBoundingClientRect().height) - before) < .5, 'No new console row or scrolling');
      for (const selector of [ '#bRefill', '#bCreditOff' ]) assert(await page.locator(selector).evaluate(el => {
        const r = el.getBoundingClientRect();
        return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
      }));
      for (const selector of [ '#bRefill', '#bCreditOff' ]) assert(await page.locator(selector).evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const t = range.getBoundingClientRect(), b = el.getBoundingClientRect();
        return t.left >= b.left && t.right <= b.right;
      }), 'Overlay labels fit inside buttons');
      assert(await page.locator('#creditOverlay').evaluate(el => el.contains(document.getElementById('bRefill'))));
      await page.screenshot({
        path: `output/credit-overlay/${engine}-${name}.png`
      });
      await page.locator('#bRefill').focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => game.credits), 1000);
      assert.equal(await page.evaluate(() => game.spinning), false);
      assert.equal(await page.locator('#creditOverlay').isVisible(), false);
      await page.evaluate(() => {
        game.credits = 10;
        updateUI();
      });
      assert(await page.locator('#creditOverlay').isVisible());
      await page.locator('#bBetDown').click();
      await page.locator('#bBetDown').click();
      assert.equal(await page.locator('#creditOverlay').isVisible(), false, 'Lower affordable bet dismisses prompt');
      await page.evaluate(() => {
        game.credits = 0;
        game.bonus.remaining = 1;
        updateUI();
      });
      assert.equal(await page.locator('#creditOverlay').isVisible(), false, 'Free spins do not require refill');
      await page.evaluate(() => {
        game.bonus.remaining = 0;
        updateUI();
      });
      await page.locator('#bCreditOff').click();
      await page.waitForFunction(() => !$('outro').classList.contains('hidden'));
      assert.equal(await page.locator('#creditOverlay').isVisible(), false);
      assert.deepEqual(errors, []);
      console.log(engine + ' ' + name + ': large badge, real exhausted spin, overlay fits, no reflow, keyboard refill, lower bet, free spins and OFF OK');
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
