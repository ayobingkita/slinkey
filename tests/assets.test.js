import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { assetList, assetHash, root } from '../tools/stamp-sw.mjs';

const read = (p) => readFileSync(new URL(p, root));
const filesIn = (dir) => readdirSync(new URL(`${dir}/`, root), { recursive: true, withFileTypes: false })
  .map((f) => `${dir}/${String(f).replaceAll('\\', '/')}`)
  .filter((f) => /\.(js|css|woff2|png|svg)$/.test(f));

test('every offline asset exists', () => {
  for (const path of assetList()) if (path !== './') assert.ok(existsSync(new URL(path, root)), path);
});

test('every script, style, font and icon is available offline', () => {
  const cached = new Set(assetList());
  for (const path of ['js', 'css', 'fonts', 'icons'].flatMap(filesIn)) assert.ok(cached.has(`./${path}`), `${path} missing from sw.js`);
});

test('the offline cache version matches the files (run node tools/stamp-sw.mjs)', () => {
  assert.match(read('sw.js').toString(), new RegExp(`const VERSION = 'woodshed-${assetHash()}';`));
});

test('every module is preloaded by the page', () => {
  const html = read('index.html').toString();
  for (const path of filesIn('js')) assert.ok(html.includes(`rel="modulepreload" href="${path}"`), path);
});

test('manifest icons exist and paths are relative', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.start_url, './');
  for (const icon of manifest.icons) assert.ok(existsSync(new URL(icon.src, root)), icon.src);
});

test('first load stays under 150 KB compressed', () => {
  const first = assetList().filter((p) => /\.(html|js|css|woff2)$/.test(p));
  const bytes = first.reduce((sum, p) => sum + (p.endsWith('.woff2') ? read(p).length : gzipSync(read(p)).length), 0);
  console.log(`first load: ${(bytes / 1024).toFixed(1)} KB compressed`);
  assert.ok(bytes < 150 * 1024, `${bytes} bytes`);
});
