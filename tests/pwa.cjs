const {chromium: chromium} = require(require.resolve('playwright', {
  paths: [ process.cwd(), require('node:path').resolve(__dirname, '../../dino') ]
}));

const assert = require('node:assert/strict');

const http = require('node:http');

const fs = require('node:fs');

const path = require('node:path');

const root = path.resolve(__dirname, '..'), prefix = '/apps/slotmachine/';

const delivery = path.resolve(process.env.SLOT_RELEASE_DIR || root);

let version = 1, omitSong = false, omitFace = false;

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith(prefix)) {
    res.writeHead(404).end();
    return;
  }
  const relative = url.pathname.slice(prefix.length) || 'index.html';
  const file = path.resolve(delivery, relative);
  if (!file.startsWith(delivery + path.sep) || omitSong && relative.endsWith('.mp3') || omitFace && relative === 'assets/logoFace.png') {
    res.writeHead(404).end();
    return;
  }
  try {
    let body = fs.readFileSync(file);
    if (relative === 'service-worker.js') body = Buffer.from(body.toString().replace(/lucky-seven-v\d+/, `lucky-seven-v${version}`));
    const type = {
      '.html': 'text/html',
      '.js': 'text/javascript',
      '.webmanifest': 'application/manifest+json',
      '.png': 'image/png',
      '.mp3': 'audio/mpeg'
    }[path.extname(file)];
    res.writeHead(200, {
      'Content-Type': type || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});

async function fakePrompt(page, outcome = 'dismissed') {
  await page.evaluate(outcome => {
    const event = new Event('beforeinstallprompt', {
      cancelable: true
    });
    window.promptCalls = 0;
    event.prompt = async () => {
      window.promptCalls++;
    };
    event.userChoice = Promise.resolve({
      outcome: outcome
    });
    dispatchEvent(event);
    if (!event.defaultPrevented) throw Error('Native prompt was not deferred');
  }, outcome);
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}${prefix}`;
  const browser = await chromium.launch();
  try {
    fs.mkdirSync(path.join(root, 'output/pwa'), {
      recursive: true
    });
    const context = await browser.newContext();
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    assert.equal(await page.locator('#install-app').isVisible(), true);
    const manifest = await page.evaluate(async () => (await fetch('manifest.webmanifest')).json());
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.icons.length, 2);
    for (const size of [ 192, 512 ]) assert(fs.existsSync(path.join(root, `assets/icon-${size}.png`)));
    // Defer Chromium's one-shot prompt, with no dialog until a trusted click.
    await fakePrompt(page);
    assert.equal(await page.evaluate(() => promptCalls), 0);
    await page.locator('#install-app').click();
    assert.equal(await page.evaluate(() => promptCalls), 1);
    assert.equal(await page.locator('#install-help').isVisible(), false);
    const snooze = await page.evaluate(() => JSON.parse(localStorage.getItem('lucky7.install-nudge')));
    assert.equal(snooze.dismissed, 1);
    assert(snooze.until > Date.now() + 13 * 864e5);
    // Second completed session offers a non-modal hint on the start screen.
    await page.evaluate(() => localStorage.removeItem('lucky7.install-nudge'));
    await page.reload();
    await fakePrompt(page);
    await page.evaluate(() => dispatchEvent(new Event('lucky7:round-finished')));
    assert.equal(await page.locator('#install-nudge').isVisible(), false);
    await page.evaluate(() => dispatchEvent(new Event('lucky7:round-finished')));
    await page.waitForFunction(() => !document.getElementById('install-nudge').hidden);
    assert.equal(await page.evaluate(() => !!document.querySelector('dialog[open]')), false);
    for (const [name, width, height] of [ [ 'desktop', 1280, 900 ], [ 'portrait', 390, 844 ], [ 'landscape', 844, 390 ], [ 'small', 320, 568 ], [ 'phone-landscape', 673, 280 ] ]) {
      await page.setViewportSize({
        width: width,
        height: height
      });
      await page.waitForTimeout(200);
      const layout = await page.evaluate(() => {
        const content = document.querySelector('#intro .screen-inner').getBoundingClientRect();
        const load = document.getElementById('bLoad').getBoundingClientRect();
        const nudge = document.getElementById('install-nudge').getBoundingClientRect();
        const install = document.getElementById('install-app').getBoundingClientRect();
        return {
          fits: content.top >= 0 && content.bottom <= innerHeight && content.width <= innerWidth,
          clear: nudge.top >= load.bottom,
          installClear: install.bottom <= load.top || install.left >= load.right
        };
      });
      assert.deepEqual(layout, {
        fits: true,
        clear: true,
        installClear: true
      }, name);
      await page.screenshot({
        path: `output/pwa/install-${name}.png`
      });
    }
    await page.locator('#install-later').click();
    assert.equal(await page.locator('#install-nudge').isVisible(), false);
    await page.reload();
    await fakePrompt(page);
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#install-nudge').isVisible(), false);
    // Native acceptance hides both entries immediately; installed event closes help too.
    await fakePrompt(page, 'accepted');
    await page.locator('#install-app').click();
    assert.equal(await page.locator('#install-app').isVisible(), false);
    await page.evaluate(() => dispatchEvent(new Event('appinstalled')));
    // Cached game, silhouette, fonts, icons and music still work without network.
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => typeof render_game_to_text === 'function');
    assert.equal(await page.locator('.brand-silhouette').first().evaluate(im => im.complete && im.naturalWidth > 0), true);
    const background = await page.evaluate(async () => {
      const response = await fetch('assets/background-bronx.webp'), bytes = await response.arrayBuffer();
      const image = await createImageBitmap(new Blob([ bytes ], {
        type: 'image/webp'
      }));
      return {
        status: response.status,
        bytes: bytes.byteLength,
        width: image.width,
        height: image.height
      };
    });
    assert.equal(background.status, 200);
    assert(background.bytes < 5e5);
    assert.equal(background.width, 1672);
    assert.equal(background.height, 941);
    const reload = await page.evaluate(async () => {
      const response = await fetch('assets/reload.wav');
      const bytes = new Uint8Array(await response.arrayBuffer());
      return {
        status: response.status,
        size: bytes.length,
        magic: String.fromCharCode(...bytes.slice(0, 4))
      };
    });
    assert.deepEqual(reload, {
      status: 200,
      size: 39148,
      magic: 'RIFF'
    });
    const tag = await page.evaluate(async () => {
      const r = await fetch('assets/m24-mic-drop.wav');
      const b = new Uint8Array(await r.arrayBuffer());
      return {
        status: r.status,
        size: b.length,
        magic: String.fromCharCode(...b.slice(0, 4))
      };
    });
    assert.equal(tag.status, 200);
    assert.equal(tag.magic, 'RIFF');
    assert.equal(tag.size, fs.statSync(path.join(root, 'assets/m24-mic-drop.wav')).size);
    for (const track of [ 'assets/lucky-seven-song.mp3', 'assets/lucky-seven-theme.mp3' ]) {
      const range = await page.evaluate(async track => {
        const response = await fetch(track, {
          headers: {
            Range: 'bytes=100-199'
          }
        });
        return {
          status: response.status,
          size: (await response.arrayBuffer()).byteLength,
          range: response.headers.get('Content-Range')
        };
      }, track);
      assert.equal(range.status, 206);
      assert.equal(range.size, 100);
      assert(range.range.startsWith('bytes 100-199/'));
    }
    await page.locator('#ghetto-sound').click();
    await page.locator('#ghetto-sound').click();
    await page.locator('#bLoad').click();
    assert.equal(await page.locator('#intro').evaluate(el => el.classList.contains('hidden')), true);
    await page.waitForFunction(() => ReloadFX.audio.currentTime > 0 && !ReloadFX.audio.error);
    assert.equal(await page.evaluate(() => Music.want), 'loop');
    await page.waitForFunction(() => !!Music.els.loop && !Music.els.loop.paused && Music.els.loop.currentTime > 0);
    await page.evaluate(() => {
      MicDrop.audio.currentTime = 0;
      return MicDrop.audio.play();
    });
    await page.waitForFunction(() => MicDrop.audio.currentTime > .1 && !MicDrop.audio.error);
    await page.evaluate(() => MicDrop.audio.pause());
    await context.setOffline(false);
    console.log('Install flow, deferred prompt, snooze, responsive layouts, offline game/audio: OK');
    // Real worker upgrade: staged while playing, consent only on the start screen.
    const other = await context.newPage();
    await other.goto(url);
    version = 2;
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration()).waiting);
    assert.equal(await page.locator('#update-notice').isVisible(), false);
    await page.evaluate(() => {
      game.off = true;
      showIntro();
    });
    await page.waitForFunction(() => !document.getElementById('update-notice').hidden);
    await page.locator('#update-later').click();
    assert.equal(await page.locator('#update-notice').isVisible(), false);
    await page.reload();
    await page.waitForFunction(() => !document.getElementById('update-notice').hidden);
    await page.screenshot({
      path: 'output/pwa/update.png'
    });
    await page.locator('#update-yes').click();
    await page.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL && document.getElementById('bLoad') && !document.getElementById('bLoad').disabled);
    await page.waitForFunction(async () => (await caches.keys()).includes('lucky-seven-v2'));
    await other.waitForFunction(() => !document.getElementById('update-notice').hidden);
    assert.equal(await other.locator('#update-message').textContent(), 'The app was updated in another window. Reload when you are ready.');
    assert.equal(await page.evaluate(async () => (await caches.keys()).includes('lucky-seven-v1')), false);
    // Incomplete required assets do not replace the working offline version.
    omitFace = true;
    version = 3;
    await page.evaluate(async () => {
      try {
        await (await navigator.serviceWorker.getRegistration()).update();
      } catch {}
    });
    await page.waitForFunction(async () => !(await navigator.serviceWorker.getRegistration()).installing);
    assert.equal(await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting), false);
    await context.setOffline(true);
    await page.reload();
    assert.equal(await page.locator('.brand-silhouette').first().evaluate(im => im.complete && im.naturalWidth > 0), true);
    await context.setOffline(false);
    omitFace = false;
    console.log('Waiting updates, consent, multiple tabs, failed required download: OK');
    // Optional music can be missing on first install.
    const noMusic = await browser.newContext();
    const quiet = await noMusic.newPage();
    omitSong = true;
    version = 4;
    await quiet.goto(url);
    await quiet.waitForFunction(() => !!navigator.serviceWorker.controller);
    await noMusic.setOffline(true);
    await quiet.reload();
    assert.equal(await quiet.evaluate(() => typeof render_game_to_text), 'function');
    await noMusic.close();
    omitSong = false;
    // Platform-specific fallback and installed display mode.
    const ios = await browser.newContext({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'
    });
    const iphone = await ios.newPage();
    await iphone.goto(url);
    await iphone.locator('#install-app').click();
    await iphone.waitForFunction(() => document.getElementById('install-help').open);
    assert.match(await iphone.locator('#install-instructions').textContent(), /Share → Add to Home Screen/);
    await iphone.keyboard.press('Escape');
    assert.equal(await iphone.locator('#install-help').isVisible(), false);
    await ios.close();
    const app = await browser.newContext();
    await app.addInitScript(() => {
      Object.defineProperty(navigator, 'standalone', {
        get: () => true
      });
    });
    const installed = await app.newPage();
    await installed.goto(url);
    assert.equal(await installed.locator('#install-app').isVisible(), false);
    await app.close();
    assert.deepEqual(errors, []);
    await context.close();
    console.log('Missing optional music, iOS guidance and installed-app detection: OK');
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
  server.close();
});
