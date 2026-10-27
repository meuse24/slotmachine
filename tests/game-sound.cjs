const { gameUrl } = require('./helpers/game.cjs');

const {chromium: chromium} = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs');

async function cycle(page, id) {
  for (const [mode, track, label] of [ [ 1, 'song', 'VOC ON' ], [ 2, 'loop', 'INST ON' ], [ 0, null, 'SOUND OFF' ] ]) {
    const before = await page.evaluate(() => game.credits);
    await page.locator('#' + id).focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => themeMode), mode);
    if (track) await page.waitForFunction(track => ghettoPlaying && Music.want === track && Music.els[track].currentTime > .15 && Object.entries(Music.els).every(([n, a]) => n === track || a.paused), track); else await page.waitForFunction(() => !ghettoPlaying && Object.values(Music.els).every(a => a.paused));
    for (const button of [ 'ghetto-sound', 'ghetto-sound-game', 'ghetto-sound-outro' ]) {
      assert.equal(await page.locator('#' + button + ' .sound-action').textContent(), label);
      assert.equal(await page.locator('#' + button).getAttribute('data-mode'), String(mode));
    }
    assert.equal(await page.evaluate(() => game.credits), before, 'Enter on theme switch must not spin');
  }
}

(async () => {
  const browser = await chromium.launch();
  fs.mkdirSync('output/game-sound', {
    recursive: true
  });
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
      assert.equal(await page.evaluate(() => themeMode), 0);
      await cycle(page, 'ghetto-sound');
      await page.locator('#ghetto-sound').click();
      await page.locator('#bLoad').click();
      await page.waitForFunction(() => Music.want === 'song' && ghettoPlaying);
      await page.locator('#ghetto-sound-game').click();
      await page.waitForFunction(() => Music.want === 'loop' && ghettoPlaying && Music.els.song.paused);
      await page.locator('#bSound').click();
      assert.equal(await page.evaluate(() => SFX.muted), true);
      assert.equal(await page.evaluate(() => Music.enabled), true);
      await page.waitForFunction(() => ghettoPlaying);
      await page.locator('#bSound').click();
      assert.equal(await page.evaluate(() => SFX.muted), false);
      await page.locator('#ghetto-sound-game').click();
      await cycle(page, 'ghetto-sound-game');
      await page.locator('#ghetto-sound-game').click();
      await page.locator('#ghetto-sound-game').click();
      await page.waitForFunction(() => Music.want === 'loop' && ghettoPlaying);
      await page.screenshot({
        path: `output/game-sound/${name}-inst.png`
      });
      assert(await page.locator('#ghetto-sound-game').evaluate(el => {
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
      }));
      await page.locator('#bPower').click();
      await page.waitForFunction(() => !!game.cash);
      await page.evaluate(() => game.cash.start -= game.cash.dur);
      await page.waitForFunction(() => !$('outro').classList.contains('hidden') && Music.want === 'loop' && ghettoPlaying);
      await page.locator('#ghetto-sound-outro').click();
      await cycle(page, 'ghetto-sound-outro');
      await page.locator('#ghetto-sound-outro').click();
      await page.waitForFunction(() => ghettoPlaying && Music.want === 'song');
      await page.screenshot({
        path: `output/game-sound/${name}-voc-outro.png`
      });
      await page.locator('#bAgain').click();
      assert.equal(await page.evaluate(() => themeMode), 1);
      await page.locator('#ghetto-sound').click();
      await page.reload();
      await page.waitForFunction(() => symbolsLoaded);
      assert.equal(await page.evaluate(() => themeMode), 0);
      assert.equal(await page.locator('#ghetto-sound .sound-action').textContent(), 'SOUND OFF');
      await page.locator('#bLoad').click();
      await page.waitForFunction(() => ghettoPlaying && Music.want === 'song');
      await page.locator('#ghetto-sound-game').click();
      await page.waitForFunction(() => ghettoPlaying && Music.want === 'loop');
      await page.locator('#ghetto-sound-game').click();
      await page.locator('#bPower').click();
      await page.waitForFunction(() => !!game.cash);
      await page.evaluate(() => game.cash.start -= game.cash.dur);
      await page.waitForFunction(() => !$('outro').classList.contains('hidden'));
      await page.waitForTimeout(500);
      assert.equal(await page.evaluate(() => themeMode), 0);
      assert.equal(await page.evaluate(() => ghettoPlaying), false);
      assert.deepEqual(errors, []);
      console.log(name + ': OFF/VOC/INST rotation on all screens, exact labels, real tracks, FX independence, keyboard, persistence and OFF outro OK');
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
