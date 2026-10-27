const { gameUrl } = require('./helpers/game.cjs');

const {chromium: chromium, firefox: firefox, webkit: webkit} = require('playwright'), assert = require('node:assert/strict');

(async () => {
  const engine = process.env.SLOT_BROWSER || 'chromium', browser = await {
    chromium: chromium,
    firefox: firefox,
    webkit: webkit
  }[engine].launch();
  try {
    const page = await browser.newPage({
      viewport: {
        width: 390,
        height: 844
      }
    }), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      Element.prototype.requestFullscreen = () => Promise.resolve();
    });
    await page.goto(gameUrl);
    await page.waitForFunction(() => symbolsLoaded);
    await page.evaluate(() => {
      window.reloadPlays = 0;
      window.reloadPlayer = ReloadFX.audio;
      window.reloadSnapshots = [];
      ReloadFX.audio.addEventListener('play', () => reloadPlays++);
      ReloadFX.audio.addEventListener('playing', () => {
        reloadSnapshots[reloadPlays - 1] = {
          volume: ReloadFX.audio.volume,
          duck: Music.reloadDuck,
          start: ReloadFX.audio.currentTime
        };
      });
    });
    await page.locator('#bLoad').click();
    await page.waitForFunction(() => reloadPlays === 1 && ReloadFX.audio.currentTime > .03);
    assert.equal(await page.evaluate(() => reloadSnapshots[0].volume), 1);
    assert.equal(await page.evaluate(() => reloadSnapshots[0].duck), .25);
    assert.equal(await page.evaluate(() => game.credits), 1000, 'Load sound does not spend credits');
    await page.waitForFunction(() => ReloadFX.audio.ended && Music.reloadDuck === 1);
    const duration = await page.evaluate(() => ReloadFX.audio.duration);
    assert(Math.abs(duration - .814667) < .01);
    await page.evaluate(() => {
      game.off = true;
      $('intro').classList.remove('hidden');
      ReloadFX.audio.playbackRate = .25;
    });
    await page.locator('#bLoad').click();
    await page.waitForFunction(() => reloadPlays === 2 && !ReloadFX.audio.paused);
    assert(await page.evaluate(() => reloadSnapshots[1].start < .2), 'Replay restarts near zero');
    assert(await page.evaluate(() => reloadPlayer === ReloadFX.audio), 'Reuse a single player, restarting at zero');
    await page.locator('#bSound').click();
    await page.waitForFunction(() => ReloadFX.audio.paused && Music.reloadDuck === 1);
    assert.equal(await page.evaluate(() => SFX.muted), true);
    await page.evaluate(() => {
      game.off = true;
      $('intro').classList.remove('hidden');
    });
    await page.locator('#bLoad').click();
    await page.waitForTimeout(350);
    assert.equal(await page.evaluate(() => reloadPlays), 2);
    assert.equal(await page.evaluate(() => ReloadFX.audio.paused), true);
    assert.equal(await page.evaluate(() => Music.enabled), true);
    await page.waitForFunction(() => ghettoPlaying);
    assert.deepEqual(errors, []);
    console.log(engine + ': real WAV playback at volume 1, music duck/restore, duration, replay, no credit changes, FX mute and music independence OK');
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
