// Generates simple PNG icons (red rounded square with a gold megaphone-ish mark). No deps.
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };

function png(size) {
  const S = 4; // supersample for smooth edges
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const r = size * 0.22;
  const inRounded = (x, y) => {
    const cx = Math.min(Math.max(x, r), size - r), cy = Math.min(Math.max(y, r), size - r);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  };
  const inMark = (x, y) => {
    const u = x / size, v = y / size;
    // speaker body (trapezoid) + box
    const box = u >= 0.2 && u <= 0.34 && v >= 0.4 && v <= 0.6;
    const t = (u - 0.34) / (0.56 - 0.34);
    const cone = u >= 0.34 && u <= 0.56 && v >= 0.4 - 0.16 * t && v <= 0.6 + 0.16 * t;
    // two sound arcs
    const d = Math.hypot(u - 0.56, v - 0.5);
    const arc = u > 0.6 && ((d > 0.1 && d < 0.155) || (d > 0.21 && d < 0.265)) && Math.abs(v - 0.5) < (d * 0.75);
    return box || cone || arc;
  };
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let bg = 0, fg = 0;
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
        const px = x + (sx + 0.5) / S, py = y + (sy + 0.5) / S;
        if (inRounded(px, py)) { bg++; if (inMark(px, py)) fg++; }
      }
      const n = S * S, a = bg / n, f = bg ? fg / bg : 0;
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = Math.round(155 + (226 - 155) * f); raw[o + 1] = Math.round(23 + (179 - 23) * f); raw[o + 2] = Math.round(48 + (52 - 48) * f); raw[o + 3] = Math.round(a * 255);
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
for (const s of [16, 32, 48, 128]) writeFileSync(`public/icon-${s}.png`, png(s));
console.log("icons written");
