// Generates a crisp multi-resolution Potion app icon (PNG + Windows .ico)
// using pure Node.js (zero external deps, PNG-compressed ICO frames).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.resolve('build');
fs.mkdirSync(OUT_DIR, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter: None
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function sdRoundedBox(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

// Signed distance to our Potion Erlenmeyer flask silhouette in normalized [-1, 1] coords
function sdFlaskBody(x, y) {
  // Flask base sits at y = 0.54, neck joins at y = -0.20, top lip at y = -0.56
  // Trapezoid body from y = -0.18 (half-width 0.14) to y = 0.50 (half-width 0.46)
  const ty = clamp((y - -0.18) / (0.5 - -0.18));
  const halfW = 0.13 + ty * 0.34;
  // Rounded triangular/conical flask body
  const dSide = Math.abs(x) - halfW;
  const dBottom = y - 0.52;
  const dTop = -0.22 - y;
  const body = Math.max(dSide, dBottom, dTop) - 0.06;

  // Neck rectangle
  const neck = sdRoundedBox(x, y + 0.36, 0.12, 0.2, 0.04);

  // Smooth union
  const k = 0.08;
  const h = clamp(0.5 + (0.5 * (neck - body)) / k);
  return neck * (1 - h) + body * h - k * h * (1 - h);
}

function renderPotionIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const aa = 2.0 / size;

  for (let py = 0; py < size; py += 1) {
    const ny = ((py + 0.5) / size) * 2 - 1;
    for (let px = 0; px < size; px += 1) {
      const nx = ((px + 0.5) / size) * 2 - 1;

      // 1. Squircle glass tile background
      const dTile = sdRoundedBox(nx, ny, 0.88, 0.88, 0.24);
      const tileAlpha = 1 - smoothstep(-aa, aa, dTile);
      if (tileAlpha <= 0.001) continue;

      // Deep midnight-indigo to twilight-blue gradient backdrop
      const gradT = clamp((nx * 0.45 + ny * 0.65 + 1) * 0.5);
      let r = 24 + gradT * 26;
      let g = 27 + gradT * 22;
      let b = 52 + gradT * 44;

      // Soft ambient radial glow behind flask
      const glowDist = Math.hypot(nx, ny - 0.12);
      const glow = Math.exp(-glowDist * glowDist * 3.8);
      r += glow * 72;
      g += glow * 86;
      b += glow * 165;

      // Specular glass top-rim highlight inside squircle
      const rim = smoothstep(-0.08, 0.0, dTile) * (1 - smoothstep(0.0, aa * 1.5, dTile));
      const topGloss = clamp((-ny + 0.35) * 0.75) * smoothstep(-0.88, -0.3, ny);
      r += rim * 70 + topGloss * 18;
      g += rim * 78 + topGloss * 22;
      b += rim * 100 + topGloss * 34;

      // 2. Flask silhouette
      const dFlask = sdFlaskBody(nx, ny);
      const flaskInside = 1 - smoothstep(-aa, aa, dFlask);
      const flaskStroke = (1 - smoothstep(-aa, aa, Math.abs(dFlask) - 0.032));

      // Top rim bar of flask
      const dLip = sdSegment(nx, ny, -0.18, -0.56, 0.18, -0.56) - 0.034;
      const lipMask = 1 - smoothstep(-aa, aa, dLip);

      // Liquid fill inside bottom half of flask with gentle wave
      const waveY = 0.08 + Math.sin(nx * 6.5) * 0.035;
      const liquidMask = flaskInside * (1 - smoothstep(-aa, aa, waveY - ny));

      if (flaskInside > 0.01) {
        // Frosted glass interior tint
        const glassMix = flaskInside * 0.22;
        r = r * (1 - glassMix) + 230 * glassMix;
        g = g * (1 - glassMix) + 240 * glassMix;
        b = b * (1 - glassMix) + 255 * glassMix;
      }

      if (liquidMask > 0.01) {
        // Vibrant luminous potion gradient (violet -> indigo -> electric cyan)
        const lt = clamp((nx + 0.5) * 0.65 + (ny - 0.05) * 0.7);
        const lr = 126 * (1 - lt) + 56 * lt;
        const lg = 98 * (1 - lt) + 189 * lt;
        const lb = 248 * (1 - lt) + 248 * lt;
        const lm = liquidMask * 0.92;
        r = r * (1 - lm) + lr * lm;
        g = g * (1 - lm) + lg * lm;
        b = b * (1 - lm) + lb * lm;
      }

      // Effervescent bubbles inside the potion
      const b1 = 1 - smoothstep(-aa, aa, Math.hypot(nx + 0.1, ny - 0.30) - 0.052);
      const b2 = 1 - smoothstep(-aa, aa, Math.hypot(nx - 0.11, ny - 0.21) - 0.036);
      const b3 = 1 - smoothstep(-aa, aa, Math.hypot(nx + 0.02, ny - 0.15) - 0.026);
      const bubble = clamp(b1 + b2 + b3) * flaskInside;
      if (bubble > 0.01) {
        r = r * (1 - bubble * 0.75) + 240 * (bubble * 0.75);
        g = g * (1 - bubble * 0.75) + 248 * (bubble * 0.75);
        b = b * (1 - bubble * 0.75) + 255 * (bubble * 0.75);
      }

      // Crisp luminous glass outline + flask lip
      const outline = clamp(Math.max(flaskStroke, lipMask));
      if (outline > 0.01) {
        const om = outline * 0.95;
        r = r * (1 - om) + 236 * om;
        g = g * (1 - om) + 242 * om;
        b = b * (1 - om) + 255 * om;
      }

      const idx = (py * size + px) * 4;
      buf[idx] = Math.round(clamp(r / 255) * 255);
      buf[idx + 1] = Math.round(clamp(g / 255) * 255);
      buf[idx + 2] = Math.round(clamp(b / 255) * 255);
      buf[idx + 3] = Math.round(tileAlpha * 255);
    }
  }

  return encodePng(size, size, buf);
}

function buildIco(entries) {
  const count = entries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: ICO
  header.writeUInt16LE(count, 4);

  const dir = Buffer.alloc(16 * count);
  let offset = 6 + 16 * count;

  entries.forEach(({ size, png }, i) => {
    const base = i * 16;
    dir[base] = size >= 256 ? 0 : size;
    dir[base + 1] = size >= 256 ? 0 : size;
    dir[base + 2] = 0;
    dir[base + 3] = 0;
    dir.writeUInt16LE(1, base + 4); // planes
    dir.writeUInt16LE(32, base + 6); // bpp
    dir.writeUInt32LE(png.length, base + 8);
    dir.writeUInt32LE(offset, base + 12);
    offset += png.length;
  });

  return Buffer.concat([header, dir, ...entries.map((e) => e.png)]);
}

const sizes = [16, 24, 32, 48, 64, 128, 256];
const frames = sizes.map((size) => ({ size, png: renderPotionIcon(size) }));

const png256 = frames[frames.length - 1].png;
fs.writeFileSync(path.join(OUT_DIR, 'icon.png'), png256);
fs.writeFileSync(path.join(OUT_DIR, 'icon.ico'), buildIco(frames));

console.log('Generated build/icon.png and build/icon.ico successfully.');
