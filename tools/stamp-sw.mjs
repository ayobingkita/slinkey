// Stamps sw.js with a hash of everything it caches, so installed phones pick up new releases.
// Run after changing any app file: node tools/stamp-sw.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const root = new URL('..', import.meta.url);
const sw = () => readFileSync(new URL('sw.js', root), 'utf8');

export const assetList = () => [...sw().match(/const ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

export function assetHash() {
  const hash = createHash('sha256');
  for (const path of assetList()) {
    if (path === './') continue;
    hash.update(path);
    const body = readFileSync(new URL(path, root));
    hash.update(/\.(woff2|png)$/.test(path) ? body : body.toString().replaceAll('\r\n', '\n'));
  }
  return hash.digest('hex').slice(0, 10);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL('sw.js', root), sw().replace(/const VERSION = '[^']*';/, `const VERSION = 'woodshed-${assetHash()}';`));
  console.log(`sw.js stamped woodshed-${assetHash()}`);
}
