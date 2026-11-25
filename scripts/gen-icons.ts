/**
 * PWA 图标生成（epic-13）：程序化 PNG（零依赖：zlib + 手写 chunk/CRC）。
 * 用法：pnpm exec tsx scripts/gen-icons.ts   （产物 public/icons/icon-{192,512}.png）
 * 设计：暗底（#0a0a0a）+ 八爪鱼主题绿（#4CC38A）圆角方块 + 头部圆 + 八条触手。
 */
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** 画布：RGBA 行序；px(x,y,[r,g,b,a])。 */
function makeCanvas(size: number): { px: (x: number, y: number, rgb: [number, number, number]) => void; raw: Buffer } {
  const raw = Buffer.alloc(size * (size * 4 + 1)); // 每行前置 filter byte（None=0）
  const px = (x: number, y: number, rgb: [number, number, number]) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const o = y * (size * 4 + 1) + 1 + x * 4;
    raw[o] = rgb[0];
    raw[o + 1] = rgb[1];
    raw[o + 2] = rgb[2];
    raw[o + 3] = 0xff;
  };
  return { px, raw };
}

function drawOctopus(size: number): Buffer {
  const { px, raw } = makeCanvas(size);
  const BG: [number, number, number] = [0x0a, 0x0a, 0x0a];
  const FG: [number, number, number] = [0x4c, 0xc3, 0x8a];
  const u = size / 24; // 24 单位网格
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: None
    for (let x = 0; x < size; x++) px(x, y, BG);
  }
  const fill = (x0: number, y0: number, w: number, h: number) => {
    for (let y = Math.round(y0 * u); y < Math.round((y0 + h) * u); y++)
      for (let x = Math.round(x0 * u); x < Math.round((x0 + w) * u); x++) px(x, y, FG);
  };
  // 头部（圆角近似：三层宽度收窄）
  fill(7, 4, 10, 6);
  fill(6, 5, 12, 4);
  // 眼睛（背景色两点）
  const EYE: [number, number, number] = BG;
  for (let y = Math.round(6 * u); y < Math.round(8 * u); y++)
    for (let x = Math.round(9 * u); x < Math.round(11 * u); x++) px(x, y, EYE);
  for (let y = Math.round(6 * u); y < Math.round(8 * u); y++)
    for (let x = Math.round(13 * u); x < Math.round(15 * u); x++) px(x, y, EYE);
  // 八条触手（y=10 起，交替长短 6/4.5 单位）
  for (let i = 0; i < 8; i++) {
    const x = 6 + i * 1.5;
    const h = i % 2 === 0 ? 6 : 4.5;
    fill(x, 10, 1, h);
  }
  return raw;
}

function png(size: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(drawOctopus(size))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const outDir = join(process.cwd(), "public", "icons");
mkdirSync(outDir, { recursive: true });
for (const size of [192, 512]) {
  writeFileSync(join(outDir, `icon-${size}.png`), png(size));
  console.log(`icon-${size}.png written`);
}
