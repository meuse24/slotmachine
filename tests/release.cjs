const {chromium: chromium} = require('playwright');

const assert = require('node:assert/strict');

const fs = require('node:fs');

const path = require('node:path');

const http = require('node:http');

const root = path.resolve(__dirname, '..');

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const variant = url.pathname.startsWith('/release/') ? 'release' : 'source';
  const relative = url.pathname.replace(/^\/(?:source|release)\//, '') || 'index.html';
  const directory = path.join(root, variant === 'release' ? 'release' : '');
  const file = path.resolve(directory, relative);
  if (!file.startsWith(directory + path.sep)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const type = {
      '.html': 'text/html',
      '.js': 'text/javascript',
      '.png': 'image/png',
      '.mp3': 'audio/mpeg',
      '.webmanifest': 'application/manifest+json'
    }[path.extname(file)];
    res.writeHead(200, {
      'Content-Type': type || 'application/octet-stream'
    }).end(fs.readFileSync(file));
  } catch {
    res.writeHead(404).end();
  }
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch();
  try {
    fs.mkdirSync(path.join(root, 'output/release'), {
      recursive: true
    });
    for (const [label, width, height] of [ [ 'desktop', 1280, 900 ], [ 'portrait', 390, 844 ], [ 'landscape', 673, 280 ] ]) {
      const results = [];
      for (const variant of [ 'source', 'release' ]) {
        const context = await browser.newContext({
          viewport: {
            width: width,
            height: height
          },
          serviceWorkers: 'block'
        }), page = await context.newPage(), errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.addInitScript(() => {
          let seed = 7;
          Math.random = () => {
            seed = Math.imul(1664525, seed) + 1013904223 >>> 0;
            return seed / 4294967296;
          };
          let reelSeed = 17;
          crypto.getRandomValues = array => {
            for (let i = 0; i < array.length; i++) {
              reelSeed = Math.imul(1664525, reelSeed) + 1013904223 >>> 0;
              array[i] = reelSeed;
            }
            return array;
          };
          window.__time = 1000;
          performance.now = () => window.__time;
          window.requestAnimationFrame = () => 0;
          Element.prototype.requestFullscreen = () => Promise.resolve();
        });
        await page.goto(`http://127.0.0.1:${server.address().port}/${variant}/index.html`);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForFunction(() => symbolsLoaded);
        await page.waitForFunction(() => !document.getElementById('install-app').hidden);
        await page.addStyleTag({
          content: '*,*::before,*::after{animation:none!important;transition:none!important}'
        });
        const states = [];
        for (const screen of [ 'intro', 'game', 'paytable', 'outro' ]) {
          await page.evaluate(screen => {
            if (screen === 'game') {
              document.getElementById('bLoad').click();
              frame();
            }
            if (screen === 'paytable') {
              buildInfo();
              document.getElementById('info').showModal();
            }
            if (screen === 'outro') {
              document.getElementById('info').close();
              game.off = true;
              cashedOut = game.credits;
              showOutroStats();
              document.getElementById('outro').classList.remove('hidden');
            }
          }, screen);
          const state = await page.evaluate(() => ({
            game: JSON.parse(render_game_to_text())
          }));
          // Script source differs by design; compare visible game state and element geometry.
          const geometry = await page.locator('#intro .screen-inner, #outro .screen-inner, #bLoad, #install-app, #reels, #info, .btn').evaluateAll(els => els.map(e => {
            const r = e.getBoundingClientRect();
            return {
              id: e.id,
              x: r.x,
              y: r.y,
              w: r.width,
              h: r.height
            };
          }));
          const shot = await page.screenshot({
            path: `output/release/${label}-${variant}-${screen}.png`
          });
          states.push({
            game: state.game,
            geometry: geometry,
            shot: shot
          });
        }
        assert.deepEqual(errors, []);
        results.push(states);
        await context.close();
      }
      for (let i = 0; i < results[0].length; i++) {
        assert.deepEqual(results[0][i].game, results[1][i].game, label + ' state ' + i);
        assert.deepEqual(results[0][i].geometry, results[1][i].geometry, label + ' geometry ' + i);
        if (!results[0][i].shot.equals(results[1][i].shot)) {
          // Chromium can quantize a rounded cabinet edge clipped by the viewport one
          // channel level differently. Only tolerate that single top scanline.
          const compare = await browser.newPage();
          const diff = await compare.evaluate(async sources => {
            const images = await Promise.all(sources.map(async src => {
              const im = new Image;
              im.src = src;
              await im.decode();
              return im;
            }));
            const pixels = images.map(im => {
              const c = document.createElement('canvas');
              c.width = im.width;
              c.height = im.height;
              const g = c.getContext('2d');
              g.drawImage(im, 0, 0);
              return g.getImageData(0, 0, c.width, c.height).data;
            });
            let count = 0, max = 0, lastRow = 0;
            for (let k = 0; k < pixels[0].length; k += 4) {
              let d = 0;
              for (let ch = 0; ch < 4; ch++) d = Math.max(d, Math.abs(pixels[0][k + ch] - pixels[1][k + ch]));
              if (d) {
                count++;
                max = Math.max(max, d);
                lastRow = Math.max(lastRow, Math.floor(k / 4 / images[0].width));
              }
            }
            return {
              count: count,
              max: max,
              lastRow: lastRow
            };
          }, [ results[0][i].shot, results[1][i].shot ].map(bytes => 'data:image/png;base64,' + bytes.toString('base64')));
          await compare.close();
          assert(diff.count <= 100 && diff.max <= 1 && diff.lastRow === 0, label + ' screenshot ' + i + ' differs: ' + JSON.stringify(diff));
        }
      }
      console.log(label + ': 4 source/release states and screenshots identical');
    }
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
  server.close();
});
