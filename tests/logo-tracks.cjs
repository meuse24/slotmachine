const { gameUrl } = require('./helpers/game.cjs');

const {chromium: chromium, firefox: firefox, webkit: webkit} = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');

async function observe(page, track, label) {
  await page.waitForFunction(track => LogoPulse.track === track && LogoPulse.target && !Music.els[track].paused && Music.els[track].currentTime > .15, track).catch(async error => {
    console.error(label, await page.evaluate(track => {
      const a = Music.els[track];
      return {
        track: LogoPulse.track,
        target: LogoPulse.target?.screen.id,
        selected: Music.want,
        time: a.currentTime,
        duration: a.duration,
        paused: a.paused,
        seeking: a.seeking,
        ready: a.readyState,
        volume: a.volume,
        loop: a.loop,
        error: a.error?.message
      };
    }, track));
    throw error;
  });
  // Observe an actual measured bass attack; quiet passages need not emit rings.
  await page.evaluate(track => {
    const a = Music.els[track], pulse = MENU_PULSES[track], start = Math.ceil(a.currentTime * LOGO_PULSE_HZ) + 10;
    for (let k = start; k < pulse.length; k++) if (parseInt(pulse[k], 16) >= (track === 'loop' ? 5 : 9) && parseInt(pulse[k], 16) - parseInt(pulse[k - 1], 16) >= (track === 'loop' ? 2 : 4)) {
      a.currentTime = Math.max(0, k / LOGO_PULSE_HZ - .3);
      break;
    }
  }, track);
  await page.waitForFunction(track => !Music.els[track].seeking && LogoPulse.track === track, track);
  const result = await page.evaluate(async track => {
    const samples = [], start = Music.els[track].currentTime, before = window.__ringHits;
    await new Promise(resolve => {
      const until = performance.now() + 2200;
      function sample() {
        if (LogoPulse.track === track) {
          const value = parseInt(MENU_PULSES[track][LogoPulse.lastIndex], 16) / 15;
          samples.push({
            actual: LogoPulse.scale,
            expected: Math.round((1 + value * (.5 + .5 * value) * .18) * 1000) / 1000
          });
        }
        if (performance.now() >= until) resolve(); else requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
    return {
      samples: samples,
      hits: __ringHits - before,
      elapsed: Music.els[track].currentTime - start,
      screen: LogoPulse.target?.screen.id
    };
  }, track);
  assert(result.samples.length > 10, label + ' animation frames');
  assert(result.elapsed > 1.3, label + ' real media progression');
  assert(new Set(result.samples.map(s => s.actual)).size > 3, label + ' moving cones');
  for (const sample of result.samples) assert.equal(sample.actual, sample.expected, label + ' matching track envelope');
  assert(result.hits > 0, label + ' bass-triggered rings');
  return result;
}

(async () => {
  fs.mkdirSync('output/logo-tracks', {
    recursive: true
  });
  const name = process.env.LOGO_BROWSER || 'chromium', browser = await {
    chromium: chromium,
    firefox: firefox,
    webkit: webkit
  }[name].launch();
  try {
    for (const [layout, width, height] of name === 'chromium' ? [ [ 'desktop', 1280, 900 ], [ 'small', 320, 568 ] ] : [ [ 'small', 320, 568 ] ]) {
      const page = await browser.newPage({
        viewport: {
          width: width,
          height: height
        }
      }), errors = [];
      page.setDefaultTimeout(20000);
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => {
        Element.prototype.requestFullscreen = () => Promise.resolve();
        localStorage.setItem('lucky7.sound', '2');
      });
      await page.goto(gameUrl);
      await page.waitForFunction(() => symbolsLoaded);
      await page.evaluate(() => {
        window.__ringHits = 0;
        const ring = LogoPulse.ring;
        LogoPulse.ring = function(...args) {
          __ringHits++;
          return ring.apply(this, args);
        };
      });
      assert.equal(await page.evaluate(() => LogoPulse.target), null);
      await page.locator('#ghetto-sound').click();
      await observe(page, 'song', 'intro vocal');
      await page.locator('#ghetto-sound').click();
      await observe(page, 'loop', 'intro instrumental');
      assert.equal(await page.evaluate(() => SFX.muted), true, 'FX off does not stop the music animation');
      await page.screenshot({
        path: `output/logo-tracks/${name}-${layout}-intro-inst.png`
      });
      await page.evaluate(() => Music.els.loop.pause());
      await page.waitForFunction(() => LogoPulse.target === null && LogoPulse.scale === 1);
      await page.evaluate(() => playSelectedMusic(.05));
      await page.waitForFunction(() => LogoPulse.track === 'loop');
      // A real seek across the end of the instrumental loop must reset onset tracking.
      await page.evaluate(() => {
        const a = Music.els.loop;
        a.currentTime = a.duration - .2;
      });
      await page.waitForFunction(() => Music.els.loop.currentTime < 1 && !Music.els.loop.seeking);
      // This Windows WebKit media backend can pause after a forced seek across an MP3
      // boundary. Resume that backend explicitly; the pulse must follow resumed audio.
      if (await page.evaluate(() => Music.els.loop.paused)) {
        console.log(name + ': media backend paused after forced loop seek; explicitly resuming');
        await page.evaluate(() => Music.els.loop.play());
      }
      await observe(page, 'loop', 'instrumental wrap');
      await page.emulateMedia({
        reducedMotion: 'reduce'
      });
      await page.waitForFunction(() => LogoPulse.target === null && LogoPulse.scale === 1);
      assert(await page.locator('#intro .speaker-membrane').first().evaluate(el => !el.style.transform));
      await page.emulateMedia({
        reducedMotion: 'no-preference'
      });
      await page.waitForFunction(() => LogoPulse.track === 'loop');
      await page.locator('#ghetto-sound').click();
      await page.waitForFunction(() => LogoPulse.target === null && Object.values(Music.els).every(a => a.paused));
      await page.locator('#ghetto-sound').click();
      await page.locator('#ghetto-sound').click();
      await page.locator('#bLoad').click();
      await page.waitForFunction(() => LogoPulse.target === null);
      await page.locator('#bPower').click();
      await page.waitForFunction(() => !!game.cash);
      await page.evaluate(() => game.cash.start -= game.cash.dur);
      await page.waitForFunction(() => !$('outro').classList.contains('hidden'));
      const outro = await observe(page, 'loop', 'outro instrumental');
      assert.equal(outro.screen, 'outro');
      await page.screenshot({
        path: `output/logo-tracks/${name}-${layout}-outro-inst.png`
      });
      await page.locator('#ghetto-sound-outro').click();
      await page.waitForFunction(() => LogoPulse.target === null);
      await page.locator('#ghetto-sound-outro').click();
      await observe(page, 'song', 'outro vocal');
      assert.deepEqual(errors, []);
      console.log(`${name}/${layout}: real vocal/instrumental cones + rings on intro/outro, envelope match, FX independence, pause/resume, loop wrap, OFF and reduced motion OK`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
