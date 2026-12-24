// Draws the app icons (strings and three inlay dots) as PNGs, with no dependencies. Run: node tools/make-icons.mjs
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const INK = [14, 14, 14];
const PAPER = [242, 241, 236];
const DOTS = [[0.27, [252, 30, 137]], [0.5, [254, 226, 60]], [0.73, [32, 199, 252]]];

const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

function png(size) {
  const rows = [];
  for (let y = 0; y < size; y += 1) {
    const row = Buffer.alloc(1 + size * 3);
    for (let x = 0; x < size; x += 1) {
      let color = INK;
      const v = (y + 0.5) / size;
      for (let s = 0; s < 6; s += 1) {
        const d = Math.abs(v - (0.25 + s * 0.1)) * size;
        const half = size * (0.003 + s * 0.0009);
        color = mix(color, PAPER, Math.max(0, Math.min(1, half - d + 0.5)) * 0.4);
      }
      for (const [cx, dot] of DOTS) {
        const d = Math.hypot(x + 0.5 - cx * size, y + 0.5 - 0.5 * size);
        color = mix(color, INK, Math.max(0, Math.min(1, size * 0.115 - d + 0.5))); // gap around each dot
        color = mix(color, dot, Math.max(0, Math.min(1, size * 0.095 - d + 0.5)));
      }
      row.set(color, 1 + x * 3);
    }
    rows.push(row);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

for (const [name, size] of [['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512]]) {
  writeFileSync(new URL(`../icons/${name}.png`, import.meta.url), png(size));
  console.log(`icons/${name}.png`);
}
