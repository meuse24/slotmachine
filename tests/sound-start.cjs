const { gameUrl } = require('./helpers/game.cjs');

const {chromium: chromium, firefox: firefox, webkit: webkit} = require('playwright'), assert = require('node:assert/strict');

(async () => {
  const engine = process.env.SLOT_BROWSER || 'chromium', browser = await {
    chromium: chromium,
    firefox: firefox,
    webkit: webkit
  }[engine].launch();
  try {
    for (const [saved, trigger] of [ [ 0, 'background' ], [ 1, 'load' ], [ 2, 'theme' ] ]) {
      const page = await browser.newPage({
        viewport: {
          width: 390,
          height: 844
        }
      }), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(saved => localStorage.setItem('lucky7.theme', String(saved)), saved);
      await page.goto(gameUrl);
      await page.waitForFunction(() => symbolsLoaded);
      const fullscreenSupported = await page.evaluate(() => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled));
      assert.equal(await page.evaluate(() => themeMode), 0);
      assert.equal(await page.locator('#ghetto-sound .sound-action').textContent(), 'SOUND OFF');
      assert(await page.evaluate(() => Object.values(Music.els).every(a => a.paused)));
      if (trigger === 'background') await page.mouse.click(4, 4); else await page.locator(trigger === 'load' ? '#bLoad' : '#ghetto-sound').click();
      await page.waitForFunction(() => themeMode === 1 && ghettoPlaying && Music.want === 'song' && Music.els.song.currentTime > .2);
      if (fullscreenSupported) await page.waitForFunction(() => !!(document.fullscreenElement || document.webkitFullscreenElement));
      assert.equal(await page.locator('#ghetto-sound .sound-action').textContent(), 'VOC ON');
      if (trigger !== 'load') {
        await page.locator('#ghetto-sound').click();
        await page.waitForFunction(() => themeMode === 2 && ghettoPlaying && Music.els.song.paused);
        await page.locator('#ghetto-sound').click();
        await page.mouse.click(4, 4);
        assert.equal(await page.evaluate(() => themeMode), 0, 'Later background clicks preserve an explicit OFF choice');
        await page.evaluate(() => {
          const exit = document.exitFullscreen || document.webkitExitFullscreen;
          if (exit && (document.fullscreenElement || document.webkitFullscreenElement)) return exit.call(document);
        });
        await page.locator('#bLoad').click();
        await page.waitForFunction(() => themeMode === 1 && ghettoPlaying && Music.want === 'song');
        if (fullscreenSupported) await page.waitForFunction(() => !!(document.fullscreenElement || document.webkitFullscreenElement));
        assert(await page.locator('#intro').evaluate(el => el.classList.contains('hidden')));
      }
      assert.deepEqual(errors, []);
      await page.close();
      console.log(`${engine}, saved ${saved}, first ${trigger}: initial OFF, VOC+fullscreen(${fullscreenSupported}), no double rotation, game forces sound ON OK`);
    }
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
