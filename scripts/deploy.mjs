// Explicit FTPS publication only. Credentials remain in ftp.txt / curl's stdin.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { deploymentFiles } from './project-config.mjs';
import { assembleSource } from './assemble-source.mjs';

const root = path.resolve(import.meta.dirname, '..');
const hash = data => createHash('sha256').update(data).digest('hex');
const read = file => fs.readFileSync(path.join(root, file));
async function remote(url) {
  for(let attempt=0;attempt<5;attempt++){
    try{
      const response=await fetch(url,{signal:AbortSignal.timeout(30000),cache:'no-store'});
      const body=Buffer.from(await response.arrayBuffer());
      return {ok:response.ok,status:response.status,body};
    }catch(error){
      if(attempt===4)throw error;
      await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));
    }
  }
}
const report = JSON.parse(read('release/size-report.json'));
assembleSource({ check: true });
const files = deploymentFiles;
assert.deepEqual(new Set(files), new Set(Object.keys(report.files)), 'Unexpected deployment files');
for (const [file, expected] of Object.entries(report.sources)) assert.equal(hash(read(file)), expected, `Stale release: ${file}; run npm run build`);
for (const file of files) assert.equal(hash(read('release/' + file)), report.files[file].sha256, `Release changed: ${file}`);

const lines = read('ftp.txt').toString().split(/\r?\n/).map(l => l.trim()).filter(Boolean);
const field = name => lines.find(l => new RegExp(`^(?:${name})\\s*[:=]`, 'i').test(l))?.replace(/^[^:=]*[:=]\s*/, '');
const supplied = lines.find(l => /^https:\/\//i.test(l)); assert(supplied, 'ftp.txt requires an HTTPS game URL');
const target = new URL(supplied);
assert(!target.username && !target.password && !target.search && !target.hash, 'Use a clean game URL');
if (!target.pathname.endsWith('/') && !path.posix.extname(target.pathname)) target.pathname += '/';
const base = new URL('./', target);
const directory = base.pathname.replace(/^\/+|\/+$/g, '');
assert(directory && !directory.split('/').includes('..'), 'Refusing root-directory deployment');
const host = field('server|host'), user = field('username|user|benutzer'), password = field('passwort|password|pass');
assert(host && user && password, 'Missing FTP configuration');
assert(!/[\r\n]/.test(host + user + password), 'Invalid FTP configuration');
const live = await remote(new URL('service-worker.js', base) + '?release=' + Date.now());
assert(live.ok || live.status === 404, `Cannot inspect live worker: HTTP ${live.status}`);
const liveCache = live.ok ? live.body.toString().match(/CACHE_NAME\s*=\s*['"]([^'"]+)/)?.[1] : null;
assert(liveCache !== report.cache, 'Live cache already has this version; bump application/cache version and rebuild');
console.log(`Release ${report.build}, ${report.cache} → ${base.href}`);
for (const file of files) console.log(`  ${file}: ${report.files[file].bytes} bytes`);
if (process.argv.includes('--dry-run')) { console.log('Dry run complete; nothing uploaded.'); process.exit(0); }

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const evidence = path.join(root, 'output', 'deploy-' + stamp); fs.mkdirSync(evidence, { recursive: true });
// Keep public pre-deployment copies locally for review/rollback, without reading private server files.
for (const file of files) {
  const response = await remote(new URL(file, base) + '?backup=' + Date.now());
  assert(response.ok || response.status === 404, `Backup failed: ${file}, HTTP ${response.status}`);
  if (response.ok) {
    const backup = path.join(evidence, 'before', file); fs.mkdirSync(path.dirname(backup), { recursive: true });
    fs.writeFileSync(backup, response.body);
  }
}
const quote = value => '"' + value.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
for (const file of files) {
  const result = spawnSync('curl', [
    '--silent', '--show-error', '--fail', '--ftp-create-dirs', '--ssl-reqd',
    '--tlsv1.2', '--tls-max', '1.2', '--connect-timeout', '15', '--max-time', '120',
    '-K', '-', '-T', path.join(root, 'release', file), `ftp://${host}/${directory}/${file}`
  ], { input: `user = ${quote(user + ':' + password)}\n`, encoding: 'utf8', windowsHide: true });
  const message = (result.stderr || '').replaceAll(password, '[redacted]').trim();
  assert.equal(result.status, 0, `FTPS upload failed for ${file}: ${message}`);
  console.log(`Uploaded ${file}`);
}
const verification = { build: report.build, cache: report.cache, url: base.href, time: new Date().toISOString(), files: [] };
for (const file of files) {
  const expected = report.files[file].sha256; let actual, status;
  for (let attempt = 0; attempt < 5; attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, 2000));
    const response = await remote(new URL(file, base) + '?verify=' + Date.now());
    status = response.status; actual = hash(response.body);
    if (response.ok && actual === expected) break;
  }
  assert.equal(status, 200, `HTTPS verification failed for ${file}`);
  assert.equal(actual, expected, `Hash mismatch on server: ${file}`);
  verification.files.push({ file, sha256: actual }); console.log(`Verified ${file}`);
}
fs.writeFileSync(path.join(evidence, 'verification.json'), JSON.stringify(verification, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'output', 'last-deployment.json'), JSON.stringify(verification, null, 2) + '\n');
console.log(`Published and verified ${base.href}`);
