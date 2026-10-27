// Development only: regenerate after changing either shipped track. Requires ffmpeg.
import fs from 'node:fs';

import path from 'node:path';

import { spawnSync } from 'node:child_process';

import assert from 'node:assert/strict';

import { audio } from './project-config.mjs';

import { assembleSource } from './assemble-source.mjs';

const root = path.resolve(import.meta.dirname, '..');

function bake(file) {
  const decoded = spawnSync('ffmpeg', [ '-v', 'error', '-i', path.join(root, file), '-af', `highpass=f=${audio.highpassHz},lowpass=f=${audio.lowpassHz}`, '-ac', '1', '-ar', String(audio.decodeSampleRate), '-f', 'f32le', 'pipe:1' ], {
    maxBuffer: 32 * 1024 * 1024,
    windowsHide: true
  });
  if (decoded.error || decoded.status !== 0) throw decoded.error || new Error(String(decoded.stderr));
  const pcm = decoded.stdout, strengths = [];
  // One PCM float occupies four bytes. The window size must match the runtime
  // pulse clock: 6000 Hz / 30 frames per second = 200 samples = 800 bytes.
  const windowBytes = audio.decodeSampleRate / audio.pulseHz * 4;
  assert(Number.isInteger(windowBytes) && windowBytes % 4 === 0);
  let background = 0;
  for (let offset = 0; offset < pcm.length; offset += windowBytes) {
    const end = Math.min(pcm.length, offset + windowBytes);
    let power = 0;
    for (let i = offset; i < end; i += 4) power += pcm.readFloatLE(i) ** 2;
    const rms = Math.sqrt(power / ((end - offset) / 4));
    background += (rms - background) * audio.backgroundSmoothing;
    strengths.push(Math.max(0, rms - background * audio.backgroundWeight));
  }
  const sorted = [ ...strengths ].sort((a, b) => a - b);
  // Normalize to the 97th percentile rather than a single outlier peak.
  const reference = sorted[Math.floor(sorted.length * audio.referencePercentile)] || 1;
  // Fast attack / decaying envelope smooths cones without inventing extra beats.
  let envelope = 0;
  const hex = strengths.map(value => {
    envelope = Math.max(Math.min(1, value / reference), envelope * audio.envelopeDecay);
    return Math.round(envelope * 15).toString(16);
  }).join('');
  console.log(`${file}: ${hex.length} bass samples, ${(hex.length / audio.pulseHz).toFixed(2)} seconds`);
  return hex;
}

const pulses = {
  song: bake('assets/lucky-seven-song.mp3'),
  loop: bake('assets/lucky-seven-theme.mp3')
};

fs.writeFileSync(path.join(root, 'src/generated/logo-pulses.json'), JSON.stringify(pulses, null, 2) + '\n');

assembleSource();
