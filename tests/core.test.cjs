const { root } = require('./helpers/game.cjs');

const {test: test} = require('node:test');

const assert = require('node:assert/strict');

const fs = require('node:fs');

const path = require('node:path');

const vm = require('node:vm');

function clock() {
  let serial = 0;
  const pending = new Map;
  const scope = vm.createContext({
    setTimeout: callback => {
      pending.set(++serial, callback);
      return serial;
    },
    clearTimeout: timer => pending.delete(timer)
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'src/game/timing.js'), 'utf8') + '\nglobalThis.flow = RoundFlow;', scope);
  return {
    flow: scope.flow,
    pending: pending
  };
}

test('a new lifecycle invalidates a callback already queued before cancellation', () => {
  const {flow: flow, pending: pending} = clock();
  let called = false;
  const timer = flow.schedule('round', 100, () => {
    called = true;
  });
  const queued = pending.get(timer);
  flow.cancelAll();
  queued();
 // Browser may have queued it before clearTimeout.
 assert.equal(called, false);
  assert.equal(flow.timers.size, 0);
});

test('replacing one transition keeps independent win cleanup and allows rescheduling', () => {
  const {flow: flow, pending: pending} = clock();
  const called = [];
  const old = flow.schedule('round', 100, () => called.push('obsolete'));
  const queued = pending.get(old);
  const win = flow.schedule('win-tail', 100, () => called.push('win'));
  const next = flow.schedule('round', 100, () => {
    called.push('round');
    flow.schedule('round', 100, () => called.push('next-round'));
  });
  queued();
  pending.get(win)();
  pending.get(next)();
  pending.get(flow.timers.get('round'))();
  assert.deepEqual(called, [ 'win', 'round', 'next-round' ]);
  assert.equal(flow.timers.size, 0);
});

test('wild substitution, scatter award and payout totals retain their contracts', () => {
  const source = fs.readFileSync(path.join(root, 'src/game/rules.js'), 'utf8');
  const rules = source.split('/*LOGIC-START*/')[1].split('/*LOGIC-END*/')[0];
  const scope = vm.createContext({});
  vm.runInContext(rules, scope);
  const result = JSON.parse(vm.runInContext(`JSON.stringify((() => {\n    const grid = Array.from({length:5}, () => [S.CASH,S.CASH,S.CASH]);\n    grid[0][1]=S.WILD;\n    const wild=evaluate(grid,2);\n    grid[0][0]=S.SCATTER;grid[2][2]=S.SCATTER;grid[4][0]=S.SCATTER;\n    const bonus=evaluate(grid,2);\n    return {wild,bonus,scatter:SCATTER_PAY[3]*2*LINES.length,free:FREE_SPINS[3]};\n  })())`, scope));
  assert.equal(result.wild.wins.length, 10);
  assert(result.wild.wins.every(win => win.count === 5));
  assert.equal(result.bonus.free, result.free);
  assert.equal(result.bonus.wins.find(win => win.line === -1).pay, result.scatter);
  for (const outcome of [ result.wild, result.bonus ]) {
    assert.equal(outcome.total, outcome.wins.reduce((total, win) => total + win.pay, 0));
  }
});

test('asset catalog retains optional audio, range serving and publication order', async () => {
  const {assets: assets, deploymentFiles: deploymentFiles} = await (import('../scripts/project-config.mjs'));
  assert.equal(deploymentFiles.at(-1), 'service-worker.js');
  assert.equal(deploymentFiles.at(-2), 'index.html');
  assert(assets.filter(asset => asset.ranges).every(asset => asset.cache === 'optional'));
  assert.equal(assets.find(asset => asset.file === 'assets/m24-mic-drop.wav').cache, 'required');
});

test('assembled worker cache policy comes from the shared catalog', async () => {
  const { assets } = await import('../scripts/project-config.mjs');
  const { assembleSource } = await import('../scripts/assemble-source.mjs');
  assembleSource({ check: true });
  const scope = vm.createContext({
    URL,
    self: { registration: { scope: 'https://example.test/game/' }, addEventListener() {} },
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8') +
    '\nglobalThis.policy = { static: STATIC_URLS, optional: OPTIONAL_URLS, ranges: MUSIC_URLS };', scope);
  const urls = entries => entries.map(asset => 'https://example.test/game/' + asset.file);
  assert.deepEqual(Array.from(scope.policy.static), urls(assets.filter(asset => ['required', 'optional'].includes(asset.cache))));
  assert.deepEqual(Array.from(scope.policy.optional), urls(assets.filter(asset => asset.cache === 'optional')));
  assert.deepEqual(Array.from(scope.policy.ranges), urls(assets.filter(asset => asset.ranges)));
});
