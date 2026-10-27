const { gameUrl } = require('./helpers/game.cjs');

const {chromium: chromium} = require('playwright');

const assert = require('node:assert/strict');

const fs = require('node:fs');

const path = require('node:path');

(async () => {
  fs.mkdirSync('output/digits', {
    recursive: true
  });
  const browser = await chromium.launch();
  try {
    for (const [name, width, height] of [ [ 'desktop', 1280, 900 ], [ 'portrait', 390, 844 ], [ 'small', 320, 568 ], [ 'landscape', 673, 280 ] ]) {
      const page = await browser.newPage({
        viewport: {
          width: width,
          height: height
        }
      }), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(gameUrl);
      await page.waitForFunction(() => symbolsLoaded);
      await page.evaluate(() => document.fonts.ready);
      await page.locator('#bLoad').click();
      await page.waitForTimeout(400);
      await page.evaluate(() => {
        game.credits = 1234567890;
        updateUI();
      });
      assert.equal(await page.locator('#mCredits .digit-readable').textContent(), '1,234,567,890');
      await page.screenshot({
        path: `output/digits/${name}-large.png`
      });
      const overflow = await page.locator('.meter output').evaluateAll(nodes => nodes.filter(el => el.querySelector('.digit-run').getBoundingClientRect().width > el.clientWidth + 2).map(el => el.id));
      assert.deepEqual(overflow, [], 'Large amounts must fit');
      await page.evaluate(() => {
        setDisplay('mCredits', '0123456789.,:');
        setDisplay('mBet', 'FREE');
        setDisplay('mWin', '0');
      });
      assert.equal(await page.locator('#mCredits img').count(), 0);
      assert.equal(await page.locator('#mCredits .digit-run').textContent(), '0123456789.,:');
      assert((await page.locator('#mCredits .digit-run').evaluate(el => getComputedStyle(el).fontFamily)).startsWith('Bungee'));
      assert.equal(await page.locator('#mCredits .digit-run').getAttribute('aria-hidden'), 'true');
      assert.equal(await page.locator('#mBet .digit-readable').textContent(), 'FREE');
      await page.evaluate(() => {
        game.credits = 1000;
        updateUI();
        showBanner('BIG FLEX', '1,234,567 CREDITS');
      });
      await page.waitForTimeout(450);
      await page.screenshot({
        path: `output/digits/${name}-win.png`
      });
      assert.equal(await page.locator('#bAmount .digit-readable').textContent(), '1,234,567 CREDITS');
      assert(await page.locator('#bAmount').evaluate(el => el.querySelector('.digit-run').scrollWidth <= el.clientWidth + 2));
      await page.evaluate(() => {
        cashedOut = 1234567;
        sessionStart = 1000;
        showOutroStats();
        $('outro').classList.remove('hidden');
        fitDisplays();
      });
      assert.equal(await page.locator('#oSession .digit-readable').textContent(), '+1,233,567');
      assert(await page.locator('#oSession').evaluate(el => el.classList.contains('number-display') && el.classList.contains('up')));
      await page.waitForTimeout(1700);
      await page.screenshot({
        path: `output/digits/${name}-outro.png`
      });
      assert.deepEqual(errors, []);
      await page.close();
      console.log(`${name}: clear block numerals/punctuation, large values, FREE, banner and outro OK`);
    }
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
