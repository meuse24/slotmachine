// Read/play-only smoke check of the deployed public game in a fresh browser profile.
const {chromium: chromium} = require('playwright');

const fs = require('node:fs');

const assert = require('node:assert/strict');

const {createHash: createHash} = require('node:crypto');

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: {
      width: 390,
      height: 844
    }
  });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const report = {
    url: 'https://meuse24.info/apps/slotmachine/',
    errors: errors
  };
  try {
    fs.mkdirSync('output/release/live', {
      recursive: true
    });
    const response = await page.goto(report.url);
    assert.equal(response.status(), 200);
    const body = await response.body();
    report.sha256 = createHash('sha256').update(body).digest('hex');
    assert.equal(report.sha256, JSON.parse(fs.readFileSync('release/size-report.json')).files['index.html'].sha256);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    report.build = await page.locator('meta[name=application-version]').getAttribute('content');
    report.caches = await page.evaluate(() => caches.keys());
    assert(report.caches.includes(JSON.parse(fs.readFileSync('release/size-report.json')).cache));
    const cdp = await context.newCDPSession(page);
    report.manifest = await cdp.send('Page.getAppManifest');
    assert.deepEqual(report.manifest.errors, []);
    report.installability = await cdp.send('Page.getInstallabilityErrors');
    assert.deepEqual(report.installability.installabilityErrors, []);
    assert.equal(await page.locator('#install-app').isVisible(), true);
    await page.screenshot({
      path: 'output/release/live/start.png'
    });
    await page.locator('#ghetto-sound').click();
    await page.waitForFunction(() => ghettoPlaying === true && Music.els.song.currentTime > .3);
    report.ghettoSound = await page.locator('#ghetto-sound').getAttribute('aria-pressed');
    assert.equal(report.ghettoSound, 'true');
    assert.equal(await page.evaluate(() => Music.els.song.paused), false);
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => typeof render_game_to_text === 'function');
    assert.equal(await page.locator('.brand-silhouette').first().evaluate(im => im.complete && im.naturalWidth > 0), true);
    report.offlineAudio = await page.evaluate(async () => {
      const response = await fetch('assets/lucky-seven-song.mp3', {
        headers: {
          Range: 'bytes=0-99'
        }
      });
      return {
        status: response.status,
        bytes: (await response.arrayBuffer()).byteLength
      };
    });
    assert.deepEqual(report.offlineAudio, {
      status: 206,
      bytes: 100
    });
    await page.locator('#bLoad').click();
    await page.waitForFunction(() => ReloadFX.audio.currentTime > 0 && !ReloadFX.audio.error);
    report.offlineReload = true;
    await page.waitForFunction(() => ghettoPlaying && Music.els.song.currentTime > .3);
    const beforeGame = await page.evaluate(() => Music.els.song.currentTime);
    await page.locator('#ghetto-sound-game').click();
    await page.waitForFunction(() => Music.want === 'loop' && ghettoPlaying && Music.els.loop.currentTime > 0 && Music.els.song.paused);
    assert(await page.evaluate(() => Music.els.song.currentTime) >= beforeGame);
    assert.equal(await page.locator('#ghetto-sound-game').getAttribute('aria-pressed'), 'true');
    report.screenMusicRouting = true;
    await page.locator('#bSpin').click();
    await page.waitForFunction(() => !game.spinning);
    await page.screenshot({
      path: 'output/release/live/offline-game.png'
    });
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({
      build: report.build,
      cache: report.caches,
      offlineAudio: report.offlineAudio,
      errors: errors
    }, null, 2));
  } finally {
    fs.writeFileSync('output/release/live/report.json', JSON.stringify(report, null, 2));
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
