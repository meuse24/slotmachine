const { gameUrl } = require('./helpers/game.cjs');

const {chromium: chromium} = require('playwright');

const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch();
  try {
    for (const [width, height] of [ [ 1280, 900 ], [ 390, 844 ], [ 320, 568 ], [ 673, 280 ] ]) {
      const page = await browser.newPage({
        viewport: {
          width: width,
          height: height
        }
      });
      page.setDefaultTimeout(20000);
      await page.addInitScript(() => {
        Element.prototype.requestFullscreen = () => Promise.resolve();
      });
      await page.goto(gameUrl);
      await page.waitForFunction(() => symbolsLoaded);
      if (await page.locator('#introSyms').isVisible()) {
        const read = () => page.locator('#introSyms img').evaluateAll(images => images.map(image => getComputedStyle(image).transform));
        const before = await read();
        await page.waitForTimeout(450);
        assert.notDeepEqual(await read(), before);
        assert.equal(before.length, 5);
        await page.emulateMedia({
          reducedMotion: 'reduce'
        });
        assert(await page.locator('#introSyms img').evaluateAll(images => images.every(image => getComputedStyle(image).animationName === 'none' && getComputedStyle(image).transform === 'none')));
        await page.emulateMedia({
          reducedMotion: 'no-preference'
        });
      }
      await page.locator('#bLoad').click();
      assert(await page.locator('#introSyms img').evaluateAll(images => images.every(image => getComputedStyle(image).animationPlayState === 'paused')));
      await page.close();
    }
    console.log('Intro symbol movement, compact layouts, reduced motion and pause OK');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
