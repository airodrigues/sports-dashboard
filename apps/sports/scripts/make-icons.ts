/**
 * Generates the PWA icons (PNG) without native deps: a heartbeat line on the app background.
 * Run: pnpm tsx scripts/make-icons.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';

const BG = [0x09, 0x09, 0x0b];
const TILE = [0x18, 0x18, 0x1b];
const LINE = [0x4c, 0x8d, 0xf6];

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size: number, pixel: (x: number, y: number) => number[]): Buffer {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixel(x, y);
      raw.set([r!, g!, b!], y * (size * 3 + 1) + 1 + x * 3);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// Heartbeat polyline in unit coordinates.
const PTS: [number, number][] = [
  [0.18, 0.55],
  [0.38, 0.55],
  [0.46, 0.34],
  [0.56, 0.72],
  [0.63, 0.5],
  [0.82, 0.5],
];

function distToSegment(px: number, py: number, [ax, ay]: [number, number], [bx, by]: [number, number]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function icon(size: number, maskable: boolean): Buffer {
  const scale = maskable ? 0.7 : 1; // keep the mark inside the maskable safe zone
  const radius = maskable ? 0 : 0.22;
  return png(size, (x, y) => {
    const u = (x + 0.5) / size;
    const v = (y + 0.5) / size;
    // rounded tile for regular icons; full bleed for maskable
    const cx = Math.min(Math.max(u, radius), 1 - radius);
    const cy = Math.min(Math.max(v, radius), 1 - radius);
    if (!maskable && Math.hypot(u - cx, v - cy) > radius) return BG;
    const lu = 0.5 + (u - 0.5) / scale;
    const lv = 0.5 + (v - 0.5) / scale;
    let d = Infinity;
    for (let i = 0; i < PTS.length - 1; i++) d = Math.min(d, distToSegment(lu, lv, PTS[i]!, PTS[i + 1]!));
    const w = 0.045;
    if (d < w) return LINE;
    if (d < w + 1.5 / size) {
      const a = (w + 1.5 / size - d) / (1.5 / size);
      return LINE.map((c, i) => Math.round(c * a + TILE[i]! * (1 - a)));
    }
    return TILE;
  });
}

const out = path.resolve(import.meta.dirname, '../public/icons');
mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, 'icon-192.png'), icon(192, false));
writeFileSync(path.join(out, 'icon-512.png'), icon(512, false));
writeFileSync(path.join(out, 'icon-maskable-512.png'), icon(512, true));
writeFileSync(path.join(out, 'apple-touch-icon.png'), icon(180, true));
console.log('icons written to', out);
