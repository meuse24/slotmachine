/*LOGIC-START*/
const SYM = [ 'SNEAKER', 'CASH', 'GUN', 'RING', 'DOLLAR', 'BAR', 'DIAMOND', 'SEVEN', 'WILD', 'SCATTER' ];

const NAMES = [ 'SNEAKER', 'CASH', 'GUN', 'RING', 'DOLLAR', 'BAR', 'DIAMOND', 'SEVEN', 'WILD', 'BONUS' ];

const S = Object.fromEntries(SYM.map((n, i) => [ n, i ]));

// Line-bet multipliers for 3 / 4 / 5 matching symbols.
const PAY = {
  0: [ 8, 25, 60 ],
  1: [ 8, 25, 60 ],
  2: [ 10, 30, 80 ],
  3: [ 12, 40, 100 ],
  4: [ 20, 60, 200 ],
  5: [ 30, 100, 300 ],
  6: [ 50, 150, 500 ],
  7: [ 75, 300, 1200 ],
  8: [ 100, 500, 2500 ]
};

// Scatter payouts multiply the total bet, regardless of paylines.
const SCATTER_PAY = {
  3: 2,
  4: 10,
  5: 50
};

// Free-spin awards depend on scatter count, not the payout multiplier above.
const FREE_SPINS = {
  3: 8,
  4: 12,
  5: 20
};

const FREE_MULT = 2;

const LINES = [ [ 1, 1, 1, 1, 1 ], [ 0, 0, 0, 0, 0 ], [ 2, 2, 2, 2, 2 ], [ 0, 1, 2, 1, 0 ], [ 2, 1, 0, 1, 2 ], [ 0, 0, 1, 2, 2 ], [ 2, 2, 1, 0, 0 ], [ 1, 0, 0, 0, 1 ], [ 1, 2, 2, 2, 1 ], [ 1, 0, 1, 2, 1 ] ];

// Symbol counts for each virtual reel, in SYM order.
const COUNTS = [ [ 6, 6, 5, 5, 4, 3, 2, 2, 1, 1 ], [ 6, 6, 5, 5, 4, 3, 2, 2, 2, 1 ], [ 6, 6, 5, 5, 4, 3, 2, 2, 2, 1 ], [ 6, 6, 5, 5, 4, 3, 2, 2, 2, 1 ], [ 6, 6, 5, 5, 4, 3, 2, 2, 1, 1 ] ];

function mulberry32(a) {
  return function() {
    a |= 0;
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Fixed seeds reproduce reel layouts; actual spin stops use separate randomness.
function buildStrips() {
  return COUNTS.map((c, ri) => {
    const rnd = mulberry32(1337 + ri * 7919), arr = [];
    c.forEach((n, si) => {
      for (let k = 0; k < n; k++) arr.push(si);
    });
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [arr[i], arr[j]] = [ arr[j], arr[i] ];
    }
    for (let pass = 0; pass < 50; pass++) {
      // Try to separate identical neighbors, including the strip's wraparound.
      let ok = true;
      for (let i = 0; i < arr.length; i++) {
        const n = (i + 1) % arr.length;
        if (arr[i] === arr[n]) {
          ok = false;
          const j = Math.floor(rnd() * arr.length);
          [arr[n], arr[j]] = [ arr[j], arr[n] ];
        }
      }
      if (ok) break;
    }
    return arr;
  });
}

const mod = (a, n) => (a % n + n) % n;

function gridFromStops(strips, stops) {
  return strips.map((st, i) => [ 0, 1, 2 ].map(r => st[mod(stops[i] - r, st.length)]));
}

/** @returns {{wins: Array<{sym:number,count:number,pay:number,line:number,cells:Array<[number,number]>}>, total:number, free:number}} Base payouts, before the free-spin multiplier. */
function evaluate(grid, lineBet) {
  const wins = [];
  let total = 0;
  LINES.forEach((ln, li) => {
    const syms = ln.map((r, i) => grid[i][r]);
    let wr = 0;
    while (wr < 5 && syms[wr] === S.WILD) wr++;
    const base = syms.find(s => s !== S.WILD);
    let best = null;
    if (base !== undefined && base !== S.SCATTER) {
      let n = 0;
      while (n < 5 && (syms[n] === base || syms[n] === S.WILD)) n++;
      if (n >= 3) best = {
        sym: base,
        count: n,
        pay: PAY[base][n - 3] * lineBet
      };
    }
    // A leading WILD run may pay more than substitution; award only the better.
    if (wr >= 3) {
      const p = PAY[S.WILD][wr - 3] * lineBet;
      if (!best || p > best.pay) best = {
        sym: S.WILD,
        count: wr,
        pay: p
      };
    }
    if (best) {
      best.line = li;
      best.cells = ln.slice(0, best.count).map((r, i) => [ i, r ]);
      wins.push(best);
      total += best.pay;
    }
  });
  const sc = [];
  grid.forEach((col, i) => col.forEach((s, r) => {
    if (s === S.SCATTER) sc.push([ i, r ]);
  }));
  let free = 0;
  if (sc.length >= 3) {
    const n = Math.min(sc.length, 5), p = SCATTER_PAY[n] * lineBet * LINES.length;
    wins.push({
      sym: S.SCATTER,
      count: n,
      pay: p,
      line: -1,
      cells: sc
    });
    total += p;
    free = FREE_SPINS[n];
  }
  return {
    wins: wins,
    total: total,
    free: free
  };
}

/*LOGIC-END*/
const strips = buildStrips();

const BETS = [ 1, 2, 3, 5, 10, 20, 50 ];

const randInt = n => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] % n;
};

// Shared animation clock in seconds; browser timer delays use milliseconds.
const now = () => performance.now() / 1000;

const fmt = n => Math.round(n).toLocaleString('en-US');

const $ = id => document.getElementById(id);
