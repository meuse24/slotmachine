// Physical Android checks. Own tab/USB origin; restore rotation and origin storage.
const {chromium: chromium} = require(require.resolve('playwright', {
  paths: [ process.cwd(), require('node:path').resolve(__dirname, '../../dino') ]
}));

const {execFileSync: execFileSync} = require('node:child_process');

const fs = require('node:fs');

const assert = require('node:assert/strict');

const attached = execFileSync('adb', [ 'devices' ], {
  encoding: 'utf8',
  windowsHide: true
}).split(/\r?\n/).filter(l => /\tdevice$/.test(l)).map(l => l.split('\t')[0]);

const serial = process.env.SLOT_ANDROID_SERIAL || (attached.length === 1 ? attached[0] : null);

assert(serial, 'Connect one authorized Android phone or set SLOT_ANDROID_SERIAL');

const adb = (...args) => execFileSync('adb', [ '-s', serial, ...args ], {
  encoding: 'utf8',
  windowsHide: true
}).trim();

const dir = 'output/pwa/device';

fs.mkdirSync(dir, {
  recursive: true
});

const url = process.env.SLOT_ANDROID_URL || 'http://127.0.0.1:8876/';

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

let browser, page, storage, registrations, cacheKeys;

(async () => {
  try {
    browser = await chromium.connectOverCDP(process.env.SLOT_CDP_URL || 'http://127.0.0.1:9236', {
      noDefaults: true,
      timeout: 20000
    });
    report.chrome = browser.version();
    page = await browser.contexts()[0].newPage();
    await page.bringToFront();
    await page.goto(new URL('manifest.webmanifest', url).href);
    storage = await page.evaluate(() => ({
      local: {
        ...localStorage
      },
      session: {
        ...sessionStorage
      }
    }));
    registrations = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map(r => r.scope));
    cacheKeys = await page.evaluate(() => caches.keys());
    await page.addInitScript(() => {
      window.__phoneInstall = false;
      window.__phoneTouches = [];
      addEventListener('beforeinstallprompt', e => {
        window.__phoneInstall = e.isTrusted;
      });
      document.addEventListener('pointerdown', e => window.__phoneTouches.push({
        trusted: e.isTrusted,
        type: e.pointerType
      }), true);
    });
    page.on('pageerror', e => report.errors.push(String(e)));
    const cdp = await page.context().newCDPSession(page);
    const touch = async selector => {
      const box = await page.locator(selector).first().boundingBox();
      assert(box, selector);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [ {
          x: box.x + box.width / 2,
          y: box.y + box.height / 2
        } ]
      });
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: []
      });
    };
    const rotate = async value => {
      adb('shell', 'settings', 'put', 'system', 'user_rotation', String(value));
      await page.waitForFunction(portrait => innerHeight > innerWidth === portrait, value === 0);
      await page.waitForTimeout(350);
    };
    adb('shell', 'settings', 'put', 'system', 'accelerometer_rotation', '0');
    await page.goto(url);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await rotate(0);
    await page.screenshot({
      path: `${dir}/start-portrait.png`
    });
    // Use the real phone's installability event, never a simulated native prompt.
    try {
      await page.waitForFunction(() => window.__phoneInstall, null, {
        timeout: 15e3
      });
    } catch {}
    report.nativePromptAvailable = await page.evaluate(() => window.__phoneInstall);
    report.installability = await cdp.send('Page.getInstallabilityErrors');
    await touch('#install-app');
    await page.waitForTimeout(1000);
    fs.writeFileSync(`${dir}/native-install.png`, execFileSync('adb', [ '-s', serial, 'exec-out', 'screencap', '-p' ], {
      windowsHide: true
    }));
    adb('shell', 'uiautomator', 'dump', '/sdcard/slotmachine-install-test.xml');
    report.installDialogXml = adb('shell', 'cat', '/sdcard/slotmachine-install-test.xml');
    fs.writeFileSync(`${dir}/native-install.xml`, report.installDialogXml);
    const htmlHelp = await page.locator('#install-help').isVisible();
    report.installDialog = htmlHelp ? 'browser instructions' : 'native browser dialog';
    if (htmlHelp) await touch('#install-close'); else adb('shell', 'input', 'keyevent', '4');
    await page.waitForTimeout(400);
    // Exercise the actual contextual hint and responsive start screen on the phone.
    await page.evaluate(() => {
      localStorage.removeItem('lucky7.install-nudge');
    });
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.evaluate(() => {
      dispatchEvent(new Event('lucky7:round-finished'));
      dispatchEvent(new Event('lucky7:round-finished'));
    });
    for (const [name, value] of [ [ 'portrait', 0 ], [ 'landscape', 1 ], [ 'reverse-landscape', 3 ] ]) {
      await rotate(value);
      const layout = await page.evaluate(() => {
        const box = document.querySelector('#intro .screen-inner').getBoundingClientRect();
        const load = document.getElementById('bLoad').getBoundingClientRect();
        const nudge = document.getElementById('install-nudge').getBoundingClientRect();
        return {
          width: innerWidth,
          height: innerHeight,
          fits: box.top >= 0 && box.bottom <= innerHeight && box.width <= innerWidth,
          nudge: !document.getElementById('install-nudge').hidden,
          clear: nudge.height === 0 || nudge.top >= load.bottom
        };
      });
      report.layouts.push({
        name: name,
        ...layout
      });
      assert(layout.fits && layout.clear, name + ': ' + JSON.stringify(layout));
      await page.screenshot({
        path: `${dir}/start-${name}.png`
      });
    }
    if (await page.locator('#install-nudge').isVisible()) {
      await touch('#install-later');
      assert.equal(await page.locator('#install-nudge').isVisible(), false);
      report.snooze = await page.evaluate(() => JSON.parse(localStorage.getItem('lucky7.install-nudge')));
    }
    await rotate(0);
    await touch('#introHint');
    await page.waitForTimeout(1000);
    report.music = await page.evaluate(() => ({
      playing: !!Music.els.song && !Music.els.song.paused,
      time: Music.els.song?.currentTime,
      pulse: LogoPulse.scale
    }));
    await touch('#bLoad');
    await page.waitForFunction(() => document.getElementById('intro').classList.contains('hidden'));
    await rotate(1);
    await touch('#bSpin');
    await page.waitForFunction(() => !game.spinning);
    await page.screenshot({
      path: `${dir}/game-landscape.png`
    });
    await touch('#bPower');
    await page.waitForFunction(() => !!game.cash || !document.getElementById('outro').classList.contains('hidden'));
    await page.evaluate(() => {
      if (game.cash) game.cash.start -= game.cash.dur;
    });
    await page.waitForFunction(() => !document.getElementById('outro').classList.contains('hidden'));
    await page.waitForFunction(() => coins.length === 0);
    for (const [name, value] of [ [ 'landscape', 1 ], [ 'portrait', 0 ] ]) {
      await rotate(value);
      await page.screenshot({
        path: `${dir}/game-over-${name}.png`
      });
      const center = await page.evaluate(() => settled.length ? (Math.min(...settled.map(c => c.x - c.r)) + Math.max(...settled.map(c => c.x + c.r))) / 2 - innerWidth / 2 : 0);
      assert(Math.abs(center) < .1);
      report.layouts.push({
        name: 'game-over-' + name,
        pileCenterOffset: center
      });
    }
    await touch('#bAgain');
    await page.waitForFunction(() => !document.getElementById('intro').classList.contains('hidden'));
    report.touches = await page.evaluate(() => window.__phoneTouches);
    assert(report.touches.some(t => t.trusted && t.type === 'touch'));
    // Force only this tab's network offline; the physical phone stays connected.
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: true,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1
    });
    await page.reload();
    await page.waitForFunction(() => typeof render_game_to_text === 'function');
    report.offline = await page.evaluate(async () => {
      const response = await fetch('assets/lucky-seven-song.mp3', {
        headers: {
          Range: 'bytes=0-99'
        }
      });
      return {
        state: JSON.parse(render_game_to_text()).screen,
        face: document.querySelector('.brand-silhouette').naturalWidth > 0,
        audioRange: response.status,
        bytes: (await response.arrayBuffer()).byteLength
      };
    });
    assert.equal(report.offline.face, true);
    assert.equal(report.offline.audioRange, 206);
    assert.equal(report.offline.bytes, 100);
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1
    });
    assert.deepEqual(report.errors, []);
    console.log(JSON.stringify({
      ...report,
      installDialogXml: undefined
    }, null, 2));
  } finally {
    if (page && !page.isClosed()) {
      try {
        await page.evaluate(async ({storage: storage, registrations: registrations, cacheKeys: cacheKeys}) => {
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
    adb('shell', 'rm', '-f', '/sdcard/slotmachine-install-test.xml');
    fs.writeFileSync(`${dir}/report.json`, JSON.stringify(report, null, 2));
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
