// Minify inline JavaScript with Terser, CSS with CSSO, then the HTML markup.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import { minify as js } from 'terser';
import { minify as css } from 'csso';
import { minify as markup } from 'html-minifier-terser';
import { assembleSource } from './assemble-source.mjs';
import { assets as catalog, assemblyInputs, deploymentFiles } from './project-config.mjs';

const root = path.resolve(import.meta.dirname, '..');
assembleSource();
const source = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const build = source.match(/name="application-version" content="([^"]+)"/)?.[1];
assert(build, 'Missing application version');
const jsOptions = { ecma: 2022, compress: { passes: 2 }, mangle: true, format: { inline_script: true, comments: /@license|Copyright/ } };
let html = source;
for (const match of [...html.matchAll(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi)].reverse()) {
  const result = await js(match[2], jsOptions);
  assert(result.code); new vm.Script(result.code);
  html = html.slice(0, match.index) + match[1] + result.code + match[3] + html.slice(match.index + match[0].length);
}
html = html.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_, open, text, close) =>
  open + css(text, { comments: false, restructure: false }).css + close);
html = await markup(html, {
  collapseWhitespace: true, conservativeCollapse: true, removeComments: true,
  removeAttributeQuotes: true, removeRedundantAttributes: true, collapseBooleanAttributes: true,
  removeOptionalTags: false, caseSensitive: true, keepClosingSlash: true,
  minifyJS: false, minifyCSS: false
});
html = '<!-- Embedded fonts: Bungee + Orbitron, SIL Open Font License. -->\n' + html.trim() + '\n';
for (const [, script] of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new vm.Script(script);
assert(Buffer.byteLength(html) < Buffer.byteLength(source), 'Release is not smaller');
const out = path.join(root, 'release'); fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), html);
const pwa = await js(fs.readFileSync(path.join(root, 'pwa.js'), 'utf8'), jsOptions);
new vm.Script(pwa.code); fs.writeFileSync(path.join(out, 'pwa.js'), pwa.code + '\n');
const assets = catalog.map(asset => asset.file).filter(file => !['index.html', 'pwa.js'].includes(file));
for (const file of assets) {
  fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
  fs.copyFileSync(path.join(root, file), path.join(out, file));
}
// Remove obsolete generated copies from before media moved into assets/.
for (const legacy of ['logoFace.png', 'lucky-seven-song.mp3', 'lucky-seven-theme.mp3']) {
  fs.rmSync(path.join(out, legacy), { force: true });
}
const hash = data => createHash('sha256').update(data).digest('hex');
const sizes = data => ({ bytes: Buffer.byteLength(data), gzipBytes: gzipSync(data, { level: 9 }).length,
  brotliBytes: brotliCompressSync(data).length, sha256: hash(data) });
const report = {
  build, cache: fs.readFileSync(path.join(out, 'service-worker.js'), 'utf8').match(/CACHE_NAME = '([^']+)'/)[1],
  source: sizes(source), release: sizes(html), savedPercent: Number((100 * (1 - Buffer.byteLength(html) / Buffer.byteLength(source))).toFixed(2)),
  // Hash sources too so deployment cannot silently use a stale release.
  sources: Object.fromEntries([...assemblyInputs, 'index.html', 'pwa.js', ...assets].map(file => [file, hash(fs.readFileSync(path.join(root, file)))])),
  files: Object.fromEntries(deploymentFiles.map(file => {
    const data = fs.readFileSync(path.join(out, file)); return [file, { bytes: data.length, sha256: hash(data) }];
  }))
};
fs.writeFileSync(path.join(out, 'size-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(`${build}: ${report.source.bytes} → ${report.release.bytes} bytes (${report.savedPercent}% smaller)`);
console.log(`Gzip: ${report.release.gzipBytes} bytes; complete release in ${out}`);
