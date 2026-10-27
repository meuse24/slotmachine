const { gameUrl, planOutcome } = require('./helpers/game.cjs');

const {chromium: chromium} = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs');

async function land(page, kind) {
  const planned = await planOutcome(page, {
    kind: kind,
    seed: 7436,
    minWins: 3
  });
  await page.locator('#bSpin').click();
  await page.evaluate(stops => {
    game.stops = stops;
    game.grid = gridFromStops(strips, stops);
    quickStop();
  }, planned.stops);
  await page.waitForFunction(() => !game.spinning);
  assert.equal(await page.evaluate(() => game.credits), planned.before - planned.bet + planned.res.total);
  await page.evaluate(() => {
    RoundFlow.cancel('round');
    if (game.roll) finishRollup();
    RoundFlow.cancel('round');
  });
  return planned;
}

(async () => {
  fs.mkdirSync('output/win-lines', {
    recursive: true
  });
  const browser = await chromium.launch();
  try {
    for (const [name, width, height] of [ [ 'desktop', 1280, 900 ], [ 'portrait', 390, 844 ], [ 'landscape', 673, 280 ] ]) {
      const page = await browser.newPage({
        viewport: {
          width: width,
          height: height
        }
      }), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => {
        localStorage.setItem('lucky7.sound', '2');
        Element.prototype.requestFullscreen = () => Promise.resolve();
      });
      await page.goto(gameUrl);
      await page.waitForFunction(() => symbolsLoaded);
      await page.locator('#bLoad').click();
      const multi = await land(page, 'multi');
      for (let idx = 0; idx < multi.res.wins.length; idx++) {
        await page.evaluate(idx => {
          game.present.start = now() - idx * LINE_WIN_SECONDS - .85;
        }, idx);
        await page.waitForFunction(idx => game.present.lastIdx === idx, idx);
        assert.equal(await page.locator('#lineAmount .digit-readable').textContent(), multi.res.wins[idx].pay.toLocaleString('en-US'));
        const state = JSON.parse(await page.evaluate(() => render_game_to_text()));
        assert.equal(state.winningLine.win.line, multi.res.wins[idx].line);
        assert.equal(await page.evaluate(() => highlight(now()).set.size), multi.res.wins[idx].count);
        if (idx < 2) await page.screenshot({
          path: `output/win-lines/${name}-line-${idx}.png`
        });
      }
      await page.evaluate(() => {
        game.present.start = now();
        game.auto = true;
        afterRound();
      });
      await page.waitForTimeout(1450);
      assert.equal(await page.evaluate(() => game.spinning), false, 'Auto waits for all lines');
      assert(await page.evaluate(() => presentationDelay(0) > 1000));
      await page.evaluate(() => {
        game.auto = false;
        RoundFlow.cancel('round');
      });
      await land(page, 'single');
      assert.equal(await page.evaluate(() => game.present.wins.length), 1);
      await page.emulateMedia({
        reducedMotion: 'reduce'
      });
      await page.screenshot({
        path: `output/win-lines/${name}-reduced.png`
      });
      const before = await page.evaluate(() => game.credits);
      await page.locator('#bSpin').click();
      await page.waitForFunction(() => $('winDetail').hidden);
      assert.equal(await page.evaluate(() => game.present), null);
      assert.equal(await page.evaluate(() => game.credits), before - await page.evaluate(() => totalBet()));
      await page.evaluate(() => {
        const rng = mulberry32(17);
        let stops;
        do {
          stops = strips.map(st => Math.floor(rng() * st.length));
        } while (evaluate(gridFromStops(strips, stops), lineBet()).total);
        game.stops = stops;
        game.grid = gridFromStops(strips, stops);
        quickStop();
      });
      await page.waitForFunction(() => !game.spinning);
      await page.evaluate(() => {
        if (game.roll) finishRollup();
        RoundFlow.cancel('round');
      });
      await land(page, 'none');
      await page.waitForFunction(() => $('winDetail').hidden);
      await land(page, 'bonus');
      const bonusIdx = await page.evaluate(() => game.present.wins.findIndex(w => w.line === -1));
      await page.evaluate(idx => {
        RoundFlow.cancel('round');
        game.present.start = now() - idx * LINE_WIN_SECONDS - .85;
      }, bonusIdx);
      await page.waitForFunction(idx => game.present.lastIdx === idx, bonusIdx);
      assert((await page.locator('#winCaption').textContent()).startsWith('BONUS'));
      assert.equal(await page.evaluate(() => highlight(now()).list[0].line), -1);
      await page.locator('#bPower').click();
      await page.waitForFunction(() => $('winDetail').hidden);
      assert.deepEqual(errors, []);
      console.log(name + ': actual multi/single/bonus/no-win, line amounts/cells, auto wait, skip, reduced motion and exit OK');
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
