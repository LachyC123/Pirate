/**
 * Builds a single-file app: dist/Project100.exe (Windows x64) — or, with --platform linux,
 * dist-app/Project100 for testing on Linux. Uses Node's Single Executable Application support:
 * the server is bundled into one script, the observer UI is embedded as assets, and both are
 * injected into an official Node.js runtime of the same version as the one running this script.
 *
 * Usage: node scripts/build-exe.mjs [--platform win|linux]
 */
import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { build } from 'esbuild';

const platform = process.argv.includes('--platform') ? process.argv[process.argv.indexOf('--platform') + 1] : 'win';
const root = path.resolve(import.meta.dirname, '..');
const work = path.join(root, 'build', 'sea');
const outDir = path.join(root, 'dist-app');
const version = process.version; // the blob must be injected into the same Node version
fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(work, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });

console.log('1/5 Building the observer UI…');
execSync('npx vite build', { cwd: root, stdio: 'inherit' });

console.log('2/5 Bundling the server…');
await build({
  entryPoints: [path.join(root, 'src/server/main.ts')],
  outfile: path.join(work, 'server.cjs'),
  bundle: true, platform: 'node', format: 'cjs', target: 'node22', minify: false, sourcemap: false, legalComments: 'none',
  external: ['bufferutil', 'utf-8-validate'],
  define: { __P100_BUNDLED__: 'true' },
  logLevel: 'warning',
});

console.log('3/5 Packing assets…');
const dist = path.join(root, 'dist');
const files = [];
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (!p.endsWith('.map')) files.push(path.relative(dist, p).split(path.sep).join('/')); } };
walk(dist);
fs.writeFileSync(path.join(work, 'ui-manifest.json'), JSON.stringify(files));
const assets = { 'ui-manifest.json': path.join(work, 'ui-manifest.json') };
for (const f of files) assets['ui/' + f] = path.join(dist, f);
fs.writeFileSync(path.join(work, 'sea-config.json'), JSON.stringify({ main: path.join(work, 'server.cjs'), output: path.join(work, 'app.blob'), disableExperimentalSEAWarning: true, useSnapshot: false, useCodeCache: false, assets }, null, 2));
execFileSync(process.execPath, ['--experimental-sea-config', path.join(work, 'sea-config.json')], { stdio: 'inherit' });

console.log(`4/5 Preparing the Node.js ${version} runtime (${platform})…`);
let exe;
if (platform === 'win') {
  const cache = path.join(root, 'build', `node-${version}-win-x64.exe`);
  if (!fs.existsSync(cache)) {
    const url = `https://nodejs.org/dist/${version}/win-x64/node.exe`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Download failed: ${url} (${res.status})`);
    const buf = Buffer.from(await res.arrayBuffer());
    const sums = await (await fetch(`https://nodejs.org/dist/${version}/SHASUMS256.txt`)).text();
    const expected = sums.split('\n').find((l) => l.endsWith(' win-x64/node.exe'))?.split(/\s+/)[0];
    const actual = crypto.createHash('sha256').update(buf).digest('hex');
    if (!expected || expected !== actual) throw new Error('Checksum mismatch for node.exe — refusing to build.');
    fs.writeFileSync(cache, buf);
    console.log('   downloaded and verified against the official SHASUMS256.txt');
  }
  exe = path.join(outDir, 'Project100.exe');
  fs.copyFileSync(cache, exe);
  stripAuthenticode(exe); // the signature would be invalid after injection; Windows treats the result as an unsigned app
} else {
  exe = path.join(outDir, 'Project100');
  fs.copyFileSync(process.execPath, exe);
  fs.chmodSync(exe, 0o755);
}

console.log('5/5 Injecting the app…');
execSync(`npx --yes postject@1.0.0-alpha.6 "${exe}" NODE_SEA_BLOB "${path.join(work, 'app.blob')}" --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2`, { cwd: root, stdio: 'inherit' });
const mb = (fs.statSync(exe).size / 1e6).toFixed(1);
console.log(`\nDone: ${path.relative(root, exe)} (${mb} MB)`);

/** Removes the PE certificate table (Authenticode signature) from a Windows executable. */
function stripAuthenticode(file) {
  const b = fs.readFileSync(file);
  const pe = b.readUInt32LE(0x3c);
  if (b.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error('Not a PE file');
  const opt = pe + 24;
  const magic = b.readUInt16LE(opt);
  const dirs = opt + (magic === 0x20b ? 112 : 96);
  const secEntry = dirs + 4 * 8;
  const certOffset = b.readUInt32LE(secEntry), certSize = b.readUInt32LE(secEntry + 4);
  b.writeUInt32LE(0, secEntry); b.writeUInt32LE(0, secEntry + 4);
  b.writeUInt32LE(0, opt + 64); // checksum
  const out = certOffset && certOffset + certSize === b.length ? b.subarray(0, certOffset) : b;
  fs.writeFileSync(file, out);
}
