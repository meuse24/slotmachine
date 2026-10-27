const {chromium: chromium, firefox: firefox, webkit: webkit} = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs');

const server = require('../scripts/serve.cjs');

const variants = [ [ 'chrome', chromium, {
  channel: 'chrome'
} ], [ 'edge', chromium, {
  channel: 'msedge'
} ], [ 'firefox', firefox, {} ], [ 'webkit', webkit, {} ] ];

async function fits(page, selector) {
  assert(await page.locator(selector).isVisible(), selector + ' visible');
  const box = await page.locator(selector).evaluate(el => {
    const r = el.getBoundingClientRect();
    return {
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      width: innerWidth,
      height: innerHeight
    };
  });
  const valid = box.left >= -1 && box.top >= -1 && box.right <= box.width + 1 && box.bottom <= box.height + 1;
  if (!valid) await page.screenshot({
    path: `output/browser-compat/failure-${Date.now()}.png`
  });
  assert(valid, selector + ' fits viewport: ' + JSON.stringify(box));
}

(async () => {
  fs.mkdirSync('output/browser-compat', {
    recursive: true
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const report = [];
  try {
    for (const [name, engine, options] of variants) {
      if (process.env.SLOT_BROWSER && process.env.SLOT_BROWSER !== name) continue;
      const browser = await engine.launch(options);
      try {
        for (const [layout, width, height] of [ [ 'desktop', 1280, 900 ], [ 'phone', 390, 844 ], [ 'small', 320, 568 ] ]) {
          const context = await browser.newContext({
            viewport: {
              width: width,
              height: height
            }
          }), page = await context.newPage(), errors = [], failed = [];
          // Desktop Firefox fullscreen uses the host monitor size, invalidating phone
          // emulation; exercise real fullscreen in desktop cases and fixed phone viewports here.
          if (layout !== 'desktop') await page.addInitScript(() => {
            Element.prototype.requestFullscreen = () => Promise.resolve();
          });
          page.on('pageerror', e => errors.push(e.message));
          page.on('response', r => {
            if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) failed.push(r.status() + ' ' + r.url());
          });
          await page.goto(`http://127.0.0.1:${server.address().port}/release/`);
          await page.waitForFunction(() => symbolsLoaded);
          await page.evaluate(() => document.fonts.ready);
          assert.equal(await page.evaluate(() => themeMode), 0);
          assert.equal(await page.locator('#ghetto-sound .sound-action').textContent(), 'SOUND OFF');
          for (const el of [ '#intro .screen-inner', '#ghetto-sound', '#bLoad', '.bronx-subtitle', '.creator-credit' ]) await fits(page, el);
          assert(await page.evaluate(() => [ ...document.querySelectorAll('img[src="assets/logoFace.png"]') ].every(im => im.complete && im.naturalWidth > 0)));
          const background = await page.evaluate(async () => {
            const im = new Image;
            im.src = 'assets/background-bronx.webp';
            await im.decode();
            return im.naturalWidth;
          });
          assert.equal(background, 1672);
          await page.screenshot({
            path: `output/browser-compat/${name}-${layout}-intro.png`
          });
          await page.locator('#ghetto-sound').click();
          await page.waitForFunction(() => ghettoPlaying && Music.want === 'song' && Music.els.song.currentTime > .1);
          await page.locator('#bLoad').click();
          await page.waitForFunction(() => $('intro').classList.contains('hidden'));
          await page.waitForFunction(() => {
            const r = $('cabinet').getBoundingClientRect();
            return r.top >= -1 && r.bottom <= innerHeight + 1;
          });
          if (layout !== 'desktop') {
            await page.setViewportSize(layout === 'small' ? {
              width: 673,
              height: 280
            } : {
              width: 844,
              height: 390
            });
            await page.waitForTimeout(250);
            for (const el of [ '#cabinet', '#console', '#bSpin', '#ghetto-sound-game' ]) await fits(page, el);
            await page.screenshot({
              path: `output/browser-compat/${name}-${layout}-landscape.png`
            });
            await page.setViewportSize({
              width: width,
              height: height
            });
            await page.waitForTimeout(250);
          }
          for (const el of [ '#cabinet', '#console', '#bSpin', '#ghetto-sound-game' ]) await fits(page, el);
          await page.locator('#ghetto-sound-game').click();
          await page.waitForFunction(() => ghettoPlaying && Music.want === 'loop' && Music.els.loop.currentTime > .1 && Music.els.song.paused);
          await page.evaluate(() => {
            setDisplay('mCredits', '1,234,567');
            fitDisplays();
          });
          assert(await page.locator('#mCredits').evaluate(el => el.querySelector('.digit-run').scrollWidth <= el.clientWidth + 2));
          await page.locator('#bInfo').click();
          assert(await page.locator('#info').isVisible());
          await page.locator('#bClose').click();
          const before = await page.evaluate(() => game.credits), bet = await page.evaluate(() => totalBet());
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
          await page.waitForFunction(() => !game.spinning);
          assert.equal(await page.evaluate(() => game.credits), before - bet);
          await page.screenshot({
            path: `output/browser-compat/${name}-${layout}-game.png`
          });
          await page.locator('#bPower').click();
          await page.waitForFunction(() => !!game.cash);
          await page.evaluate(() => game.cash.start -= game.cash.dur);
          await page.waitForFunction(() => !$('outro').classList.contains('hidden'));
          await page.waitForTimeout(1600);
          for (const el of [ '#outro .screen-inner', '#ghetto-sound-outro', '#bAgain' ]) await fits(page, el);
          await page.screenshot({
            path: `output/browser-compat/${name}-${layout}-outro.png`
          });
          await page.locator('#ghetto-sound-outro').click();
          await page.waitForFunction(() => !ghettoPlaying && Music.want === null);
          await page.locator('#bAgain').click();
          await page.waitForFunction(() => !$('intro').classList.contains('hidden'));
          assert.equal(await page.evaluate(() => themeMode), 0);
          assert.deepEqual(errors, []);
          assert.deepEqual(failed, []);
          report.push({
            browser: name,
            version: browser.version(),
            layout: layout,
            portrait: {
              width: width,
              height: height
            },
            rotation: layout !== 'desktop',
            errors: errors,
            failed: failed
          });
          console.log(`${name} ${layout}: layout/rotation, fonts/WebP, real vocal/instrumental, spin/credits, paytable, cash-out and restart OK`);
          await context.close();
        }
      } finally {
        await browser.close();
      }
    }
  } finally {
    fs.writeFileSync(`output/browser-compat/report${process.env.SLOT_BROWSER ? '-' + process.env.SLOT_BROWSER : ''}.json`, JSON.stringify(report, null, 2));
    await new Promise(r => server.close(r));
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
