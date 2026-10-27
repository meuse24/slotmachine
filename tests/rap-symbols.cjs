const { gameUrl } = require('./helpers/game.cjs');

const {chromium: chromium} = require('playwright');

const fs = require('node:fs');

const assert = require('node:assert/strict');

const path = require('node:path');

(async () => {
  const browser = await chromium.launch();
  fs.mkdirSync('output/user-artwork', {
    recursive: true
  });
  try {
    for (const [label, width, height] of [ [ 'desktop', 1280, 900 ], [ 'portrait', 390, 844 ], [ 'small', 320, 568 ] ]) {
      const page = await browser.newPage({
        viewport: {
          width: width,
          height: height
        }
      }), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(gameUrl);
      await page.waitForFunction(() => symbolsLoaded && document.querySelectorAll('.title-wordmark').length === 2);
      await page.evaluate(() => document.fonts.ready);
      assert.deepEqual(await page.evaluate(() => SYM.slice(0, 4)), [ 'SNEAKER', 'CASH', 'GUN', 'RING' ]);
      assert(await page.evaluate(() => SPRITES.every(({sharp: sharp, blur: blur}) => [ sharp, blur ].every(c => c.getContext('2d').getImageData(0, 0, SPR, SPR).data.some((v, i) => i % 4 === 3 && v > 0)))));
      const manifest = JSON.parse(fs.readFileSync('assets/user-artwork/manifest.json', 'utf8'));
      assert.equal(manifest.length, 11);
      for (const artwork of manifest) {
        // Private originals are optional; public output and embedded pixels are checked below.
        if (fs.existsSync(artwork.source)) {
          assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(artwork.source)).digest('hex'), artwork.sha256, artwork.source + ' must be current');
        }
        if (artwork.symbol === 'TITLE') continue;
 // Original title archived; current wordmark is native SVG text.
 if (artwork.transparent) {
          assert(await page.evaluate(name => {
            const image = ARTWORK_IMAGES[name], c = document.createElement('canvas');
            c.width = image.naturalWidth;
            c.height = image.naturalHeight;
            const g = c.getContext('2d');
            g.drawImage(image, 0, 0);
            const d = g.getImageData(0, 0, c.width, c.height).data;
            let transparent = 0, visible = 0;
            for (let i = 3; i < d.length; i += 4) {
              if (d[i] === 0) transparent++;
              if (d[i] > 200) visible++;
            }
            return transparent > c.width * c.height * .01 && visible > c.width * c.height * .01;
          }, artwork.symbol), artwork.symbol + ' retains transparent and visible pixels');
          if (artwork.symbol !== 'TITLE') assert(await page.evaluate(name => {
            const c = SPRITES[S[name]].sharp, d = c.getContext('2d').getImageData(0, 0, SPR, SPR).data;
            let transparent = 0;
            for (let i = 3; i < d.length; i += 4) if (d[i] === 0) transparent++;
            return transparent > SPR * SPR * .15;
          }, artwork.symbol), artwork.symbol + ' renderer must retain alpha');
        }
        const expected = 'data:image/webp;base64,' + fs.readFileSync(artwork.output).toString('base64');
        assert.equal(await page.evaluate(name => ARTWORK_IMAGES[name].src, artwork.symbol), expected);
      }
      await page.screenshot({
        path: `output/user-artwork/${label}-intro.png`
      });
      await page.locator('#bLoad').click();
      await page.waitForTimeout(600);
      for (const offset of [ 0, 5 ]) {
        await page.evaluate(offset => {
          reels.forEach((r, i) => {
            r.pos = r.strip.indexOf(i + offset) + 1;
          });
          drawReels(now(), null);
        }, offset);
        await page.screenshot({
          path: `output/user-artwork/${label}-game-${offset}.png`
        });
      }
      await page.locator('#bInfo').click();
      const names = await page.locator('#payTable b').allTextContents();
      assert.deepEqual(names.slice(-4), [ 'RING', 'GUN', 'CASH', 'SNEAKER' ]);
      await page.screenshot({
        path: `output/user-artwork/${label}-paytable.png`
      });
      await page.locator('#bClose').click();
      await page.evaluate(() => {
        game.turbo = true;
      });
      await page.locator('#bSpin').click();
      await page.waitForFunction(() => game.spinning);
      await page.waitForFunction(() => !game.spinning, {}, {
        timeout: 20000
      });
      assert(await page.evaluate(() => Number.isFinite(game.credits)));
      for (let symbol = 0; symbol < 4; symbol++) {
        const result = await page.evaluate(symbol => evaluate(Array.from({
          length: 5
        }, () => [ symbol, symbol, symbol ]), 1), symbol);
        assert.equal(result.total, [ 600, 600, 800, 1000 ][symbol]);
      }
      assert.deepEqual(errors, []);
      console.log(label + ': 10 supplied symbols, SVG title, reels, paytable, spin and unchanged payouts OK');
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
