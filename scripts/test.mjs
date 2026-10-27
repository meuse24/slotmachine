// Local, repeatable suites. Live publication and physical-phone checks remain explicit.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { assembleSource } from './assemble-source.mjs';
import { root } from './project-config.mjs';

const suites = {
  unit: ['core.test.cjs'],
  game: [
    'rap-symbols.cjs', 'digits.cjs', 'credit-overlay.cjs', 'win-lines.cjs',
    'win-effects.cjs', 'rap-features.cjs', 'street-chain.cjs', 'game-sound.cjs',
    'sound-start.cjs', 'reload-sound.cjs', 'logo-tracks.cjs', 'intro-symbols.cjs', 'lever-lock.cjs',
  ],
  pwa: ['pwa.cjs'],
  release: ['release.cjs'],
};
const choice = process.argv[2] || 'all';
const selected = choice === 'all' ? Object.keys(suites) : [choice];
assert(selected.every(name => Object.hasOwn(suites, name)), `Unknown suite: ${choice}`);
assembleSource();

async function run(args, label) {
  console.log(`Running ${label}`);
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: root, stdio: 'inherit', windowsHide: true });
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; child.kill(); }, 360000);
    child.once('error', error => { clearTimeout(timeout); reject(error); });
    child.once('exit', code => {
      clearTimeout(timeout);
      if (code === 0 && !timedOut) resolve();
      else reject(new Error(`${label} ${timedOut ? 'timed out' : 'failed: ' + code}`));
    });
  });
}

try {
  if (selected.includes('release')) await run(['scripts/build-release.mjs'], 'build');
  for (const name of selected) {
    // Two independent browser processes at a time; each writes its own artifacts.
    const tests = [...suites[name]];
    while (tests.length) {
      const batch = tests.splice(0, name === 'game' ? 2 : 1);
      const results = await Promise.allSettled(batch.map(file => run(
        file.endsWith('.test.cjs') ? ['--test', 'tests/' + file] : ['tests/' + file], file)));
      for (const result of results) if (result.status === 'rejected') throw result.reason;
    }
  }
  console.log(`Passed: ${selected.join(', ')}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
