import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

export const root = path.resolve(import.meta.dirname, '..');
const readJson = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
export const release = readJson('config/release.json');
export const assets = readJson('config/assets.json');
export const audio = readJson('config/audio.json');

// Catalog order is publication order: media first, HTML near the end, worker last.
// A missing required asset must fail installation; optional music must not.
assert.match(release.build, /^\d{4}-\d{2}-\d{2}\.\d+$/);
assert.match(release.cache, /^lucky-seven-v\d+$/);
assert.equal(new Set(assets.map(asset => asset.file)).size, assets.length);
for (const asset of assets) {
  assert(!path.isAbsolute(asset.file) && !asset.file.includes('..') && !asset.file.includes('\\'));
  assert(['required', 'optional', 'game', false].includes(asset.cache));
}
export const deploymentFiles = assets.map(asset => asset.file);
assert.equal(deploymentFiles.at(-1), 'service-worker.js');
assert.equal(deploymentFiles.at(-2), 'index.html');

export const gameSources = [
  'rules.js', 'timing.js', 'audio.js', 'branding.js', 'reels.js', 'coins.js',
  'presentation.js', 'round.js', 'controls.js', 'app.js',
].map(file => 'src/game/' + file);
export const styleSources = [
  'base.css', 'cabinet.css', 'console.css', 'screens.css', 'lever.css', 'dialogs.css',
].map(file => 'src/styles/' + file);

export const assemblyInputs = [
  'config/release.json', 'config/assets.json', 'config/audio.json', 'src/index.template.html',
  'src/service-worker.template.js', 'src/generated/fonts.css', ...styleSources,
  'src/generated/artwork.json', 'src/generated/logo-pulses.json', ...gameSources,
  'scripts/project-config.mjs', 'scripts/assemble-source.mjs', 'scripts/build-release.mjs',
];
