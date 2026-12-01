import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';

const input = 'public/img/icons/svg.svg';
const outDir = 'public/img/icons';

const sizes = [72, 96, 128, 144, 152, 180, 192, 384, 512];
const icoSizes = [16, 32, 48];

await fs.mkdir(outDir, { recursive: true });

for (const size of sizes) {
  await sharp(input)
    .resize(size, size, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toFile(path.join(outDir, `icon-${size}x${size}.png`));

  console.log(`generated icon-${size}x${size}.png`);
}

await sharp(input)
  .resize(410, 410, {
    fit: 'contain',
    background: { r: 255, g: 255, b: 255, alpha: 0 },
  })
  .extend({
    top: 51,
    bottom: 51,
    left: 51,
    right: 51,
    background: { r: 255, g: 255, b: 255, alpha: 1 },
  })
  .flatten({
    background: { r: 255, g: 255, b: 255 },
  })
  .png()
  .toFile(path.join(outDir, 'maskable_icon.png'));

console.log('generated maskable_icon.png');

// favicon.ico：多尺寸、PNG 载荷（Vista 起所有浏览器都支持）
const icoImages = await Promise.all(
  icoSizes.map(async (size) => ({
    size,
    data: await sharp(input)
      .resize(size, size, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png()
      .toBuffer(),
  })),
);

function pngToIco(images: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = icon
  header.writeUInt16LE(images.length, 4);

  const entries: Buffer[] = [];
  const payloads: Buffer[] = [];
  let offset = 6 + images.length * 16;

  for (const { size, data } of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0); // width
    entry.writeUInt8(size >= 256 ? 0 : size, 1); // height
    entry.writeUInt8(0, 2); // color palette size
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);

    offset += data.length;
    entries.push(entry);
    payloads.push(data);
  }

  return Buffer.concat([header, ...entries, ...payloads]);
}

const ico = pngToIco(icoImages);

// /img 下供 <link rel="icon"> 使用；根目录是 RSS/Windows 快捷方式等写死的兜底路径
await fs.writeFile(path.join(outDir, 'favicon.ico'), ico);
await fs.writeFile(path.join('public', 'favicon.ico'), ico);

console.log('generated favicon.ico (16/32/48) + public/favicon.ico');
