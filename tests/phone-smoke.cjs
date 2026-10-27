// Real USB-connected Android smoke test. Own tab/origin/port forwards; restore rotation.
const {chromium: chromium} = require('playwright'), {execFileSync: execFileSync} = require('node:child_process');

const fs = require('node:fs'), assert = require('node:assert/strict'), server = require('../scripts/serve.cjs');

const run = (...args) => execFileSync('adb', args, {
  encoding: 'utf8',
  windowsHide: true
}).trim();

const devices = run('devices').split(/\r?\n/).filter(l => /\tdevice$/.test(l)).map(l => l.split('\t')[0]);

const serial = process.env.SLOT_ANDROID_SERIAL || (devices.length === 1 ? devices[0] : null);

assert(serial, 'Connect one authorized Android phone or set SLOT_ANDROID_SERIAL');

const adb = (...args) => run('-s', serial, ...args), dir = 'output/phone-smoke';

fs.mkdirSync(dir, {
  recursive: true
});

const rotation = {
  auto: adb('shell', 'settings', 'get', 'system', 'accelerometer_rotation'),
  user: adb('shell', 'settings', 'get', 'system', 'user_rotation')
};

const report = {
  model: adb('shell', 'getprop', 'ro.product.model'),
  android: adb('shell', 'getprop', 'ro.build.version.release'),
  layouts: [],
  errors: []
};

let browser, page, cdp, port, forward, storage, registrations, cacheKeys;

async function touch(selector) {
  const r = await page.locator(selector).first().boundingBox();
  assert(r, selector);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [ {
      x: r.x + r.width / 2,
      y: r.y + r.height / 2
    } ]
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: []
  });
}

async function rotate(value) {
  adb('shell', 'settings', 'put', 'system', 'user_rotation', String(value));
  await page.waitForFunction(portrait => innerHeight > innerWidth === portrait, value === 0);
  await page.waitForTimeout(650);
}

async function check(name, selectors) {
  const boxes = await page.locator(selectors).evaluateAll(nodes => nodes.filter(el => getComputedStyle(el).visibility !== 'hidden').map(el => {
    const r = el.getBoundingClientRect();
    return {
      id: el.id,
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      width: innerWidth,
      height: innerHeight
    };
  }));
  for (const r of boxes) assert(r.left >= -1 && r.right <= r.width + 1 && r.top >= -1 && r.bottom <= r.height + 1, name + ': ' + JSON.stringify(r));
  report.layouts.push({
    name: name,
    viewport: await page.evaluate(() => ({
      width: innerWidth,
      height: innerHeight
    })),
    boxes: boxes
  });
  await page.screenshot({
    path: `${dir}/${name}.png`
  });
  console.log(name + ': viewport and controls fit');
}

(async () => {
  try {
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    port = server.address().port;
    adb('reverse', `tcp:${port}`, `tcp:${port}`);
    forward = adb('forward', 'tcp:0', 'localabstract:chrome_devtools_remote');
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${forward}`, {
      noDefaults: true
    });
    report.chrome = browser.version();
    page = await browser.contexts()[0].newPage();
    await page.bringToFront();
    cdp = await page.context().newCDPSession(page);
    const url = `http://127.0.0.1:${port}/release/`;
    await page.goto(url + 'manifest.webmanifest');
    ({storage: storage, registrations: registrations, cacheKeys: cacheKeys} = await page.evaluate(async () => ({
      storage: {
        local: {
          ...localStorage
        },
        session: {
          ...sessionStorage
        }
      },
      registrations: (await navigator.serviceWorker.getRegistrations()).map(r => r.scope),
      cacheKeys: await caches.keys()
    })));
    await page.addInitScript(() => {
      window.trustedTouches = 0;
      document.addEventListener('pointerdown', e => {
        if (e.isTrusted && e.pointerType === 'touch') trustedTouches++;
      }, true);
    });
    page.on('pageerror', e => report.errors.push(e.message));
    adb('shell', 'settings', 'put', 'system', 'accelerometer_rotation', '0');
    await rotate(0);
    await page.goto(url);
    await page.waitForFunction(() => symbolsLoaded && !!navigator.serviceWorker.controller);
    await page.evaluate(() => document.fonts.ready);
    report.build = await page.locator('meta[name=application-version]').getAttribute('content');
    assert.equal(await page.evaluate(() => themeMode), 0);
    await check('intro-portrait', '#intro .screen-inner,#ghetto-sound,#bLoad,.bronx-subtitle,.creator-credit');
    await touch('#ghetto-sound');
    await page.waitForFunction(() => ghettoPlaying && Music.want === 'song' && !!document.fullscreenElement);
    report.soundFullscreen = true;
    await check('intro-fullscreen', '#intro .screen-inner,#ghetto-sound,#bLoad');
    await touch('#ghetto-sound');
    await page.waitForFunction(() => themeMode === 2 && ghettoPlaying && Music.want === 'loop');
    await touch('#ghetto-sound');
    await page.waitForFunction(() => themeMode === 0 && !ghettoPlaying);
    await page.evaluate(() => {
      window.reloadStarts = 0;
      window.reloadLevels = [];
      ReloadFX.audio.addEventListener('play', () => reloadStarts++);
      ReloadFX.audio.addEventListener('playing', () => reloadLevels.push({
        volume: ReloadFX.audio.volume,
        duck: Music.reloadDuck
      }));
    });
    await touch('#bLoad');
    await page.waitForFunction(() => reloadStarts === 1 && ReloadFX.audio.currentTime > .03 && ghettoPlaying && Music.want === 'song');
    assert.equal(await page.evaluate(() => reloadLevels[0].volume), 1);
    assert.equal(await page.evaluate(() => reloadLevels[0].duck), .25);
    await page.waitForFunction(() => ReloadFX.audio.ended && Music.reloadDuck === 1);
    report.reload = {
      played: true,
      volume: 1,
      duck: .25,
      duration: await page.evaluate(() => ReloadFX.audio.duration)
    };
    await check('game-portrait', '#cabinet,#console,#bSpin,#ghetto-sound-game');
    await rotate(1);
    await check('game-landscape', '#cabinet,#console,#bSpin,#ghetto-sound-game,#leverKnob');
    const before = await page.evaluate(() => game.credits), bet = await page.evaluate(() => totalBet());
    await touch('#bSpin');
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
    report.spin = true;
    await rotate(3);
    await check('game-reverse-landscape', '#cabinet,#console,#bSpin,#ghetto-sound-game');
    const stageHeight = await page.locator('#stage').evaluate(el => el.getBoundingClientRect().height);
    await page.evaluate(() => {
      game.credits = 0;
      updateUI();
    });
    await check('credits-empty-landscape', '#creditOverlay,#bRefill,#bCreditOff');
    assert(Math.abs(await page.locator('#stage').evaluate(el => el.getBoundingClientRect().height) - stageHeight) < .5);
    await rotate(0);
    await check('credits-empty-portrait', '#creditOverlay,#bRefill,#bCreditOff');
    await touch('#bRefill');
    assert.equal(await page.evaluate(() => game.credits), 1000);
    assert(await page.evaluate(() => $('creditOverlay').hidden));
    report.creditOverlay = {
      fitsPortrait: true,
      fitsLandscape: true,
      refill: true,
      noReflow: true
    };
    await rotate(0);
    await touch('#bPower');
    await page.waitForFunction(() => !!game.cash);
    await page.evaluate(() => game.cash.start -= game.cash.dur);
    await page.waitForFunction(() => !$('outro').classList.contains('hidden'));
    await page.waitForTimeout(1700);
    await check('outro-portrait', '#outro .screen-inner,#ghetto-sound-outro,#bAgain');
    await rotate(1);
    await check('outro-landscape', '#outro .screen-inner,#ghetto-sound-outro,#bAgain');
    await touch('#bAgain');
    await page.waitForFunction(() => !$('intro').classList.contains('hidden'));
    await rotate(0);
    report.trustedTouches = await page.evaluate(() => trustedTouches);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: true,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1
    });
    await page.reload();
    await page.waitForFunction(() => symbolsLoaded);
    assert.equal(await page.evaluate(() => themeMode), 0);
    report.offline = await page.evaluate(async () => {
      const wav = await fetch('assets/reload.wav'), bg = await fetch('assets/background-bronx.webp');
      return {
        wavStatus: wav.status,
        wavBytes: (await wav.arrayBuffer()).byteLength,
        backgroundStatus: bg.status,
        face: document.querySelector('.brand-silhouette').naturalWidth > 0
      };
    });
    assert.deepEqual(report.offline, {
      wavStatus: 200,
      wavBytes: 39148,
      backgroundStatus: 200,
      face: true
    });
    await touch('#bLoad');
    await page.waitForFunction(() => ReloadFX.audio.currentTime > 0 && ghettoPlaying && Music.want === 'song');
    report.offlineReload = true;
    report.trustedTouches += await page.evaluate(() => trustedTouches);
    await page.evaluate(() => {
      game.credits = 0;
      updateUI();
    });
    await touch('#bCreditOff');
    await page.waitForFunction(() => !$('outro').classList.contains('hidden'));
    report.creditOverlay.off = true;
    assert(report.trustedTouches > 0);
    assert.deepEqual(report.errors, []);
    console.log(JSON.stringify({
      ...report,
      layouts: report.layouts.map(x => ({
        name: x.name,
        viewport: x.viewport
      }))
    }, null, 2));
  } finally {
    if (cdp) try {
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1
      });
    } catch {}
    if (page && !page.isClosed()) {
      try {
        await page.evaluate(async ({storage: storage, registrations: registrations, cacheKeys: cacheKeys}) => {
          ReloadFX.stop();
          Music.stop(0);
          for (const a of Object.values(Music.els)) a.pause();
          localStorage.clear();
          sessionStorage.clear();
          for (const [k, v] of Object.entries(storage?.local || {})) localStorage.setItem(k, v);
          for (const [k, v] of Object.entries(storage?.session || {})) sessionStorage.setItem(k, v);
          for (const r of await navigator.serviceWorker.getRegistrations()) if (!registrations?.includes(r.scope)) await r.unregister();
          for (const k of await caches.keys()) if (k.startsWith('lucky-seven-') && !cacheKeys?.includes(k)) await caches.delete(k);
        }, {
          storage: storage,
          registrations: registrations,
          cacheKeys: cacheKeys
        });
      } catch {}
      await page.close();
    }
    if (browser) await browser.close();
    adb('shell', 'settings', 'put', 'system', 'user_rotation', rotation.user);
    adb('shell', 'settings', 'put', 'system', 'accelerometer_rotation', rotation.auto);
    if (forward) adb('forward', '--remove', `tcp:${forward}`);
    if (port) adb('reverse', '--remove', `tcp:${port}`);
    await new Promise(r => server.listening ? server.close(r) : r());
    fs.writeFileSync(`${dir}/report.json`, JSON.stringify(report, null, 2));
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
