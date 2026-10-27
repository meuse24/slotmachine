const path = require('node:path');

const {pathToFileURL: pathToFileURL} = require('node:url');

const root = path.resolve(__dirname, '../..');

const gameUrl = pathToFileURL(path.join(root, 'index.html')).href;

/**
 * Select reproducible real reel stops, without replacing evaluate() or crediting
 * fabricated wins. Each browser test still starts/stops the actual reel physics.
 * The seed affects test fixtures only; production outcome randomness is untouched.
 */ async function planOutcome(page, {kind: kind, seed: seed, minWins: minWins = 2, freeSpins: freeSpins = null}) {
  return page.evaluate(({kind: kind, seed: seed, minWins: minWins, freeSpins: freeSpins}) => {
    const random = mulberry32(seed);
    for (let attempt = 0; attempt < 2e5; attempt++) {
      const stops = kind === 'big' ? strips.map(strip => strip.indexOf(S.SEVEN)) : strips.map(strip => Math.floor(random() * strip.length));
      const res = evaluate(gridFromStops(strips, stops), lineBet());
      const total = res.total * (game.bonus.active ? FREE_MULT : 1);
      const ratio = total / totalBet();
      const matches = {
        fresh: ratio > 0 && ratio < 4 && !res.free,
        dope: ratio >= 4 && ratio < 15 && !res.free,
        multi: res.wins.length >= minWins && ratio < 15 && !res.free,
        single: res.wins.length === 1 && !res.free,
        bonus: freeSpins === null ? res.free > 0 : res.free === freeSpins,
        big: ratio >= 15 && !res.free,
        none: res.total === 0 && !res.free
      };
      if (!Object.hasOwn(matches, kind)) throw Error('Unknown test outcome: ' + kind);
      if (matches[kind]) return {
        stops: stops,
        res: res,
        result: res,
        total: total,
        free: res.free,
        before: game.credits,
        credits: game.credits,
        bet: game.bonus.remaining ? 0 : totalBet(),
        serial: StreetTag.serial
      };
    }
    throw Error('No deterministic test outcome: ' + kind);
  }, {
    kind: kind,
    seed: seed,
    minWins: minWins,
    freeSpins: freeSpins
  });
}

module.exports = {
  root: root,
  gameUrl: gameUrl,
  planOutcome: planOutcome
};
