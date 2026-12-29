// Generates Android launcher icons from apps/web/scripts/icon.svg (run from apps/mobile).
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const require = createRequire(new URL('../../web/package.json', import.meta.url));
const sharp = require('sharp');
const svg = readFileSync(new URL('../../web/scripts/icon.svg', import.meta.url), 'utf8');
const res = 'android/app/src/main/res';
const fgSvg = svg
  .replace('<rect width="1024" height="1024" fill="url(#bg)"/>', '<g transform="translate(205 205) scale(0.6)">')
  .replace('</svg>', '</g></svg>');
const sizes = { mdpi: [48, 108], hdpi: [72, 162], xhdpi: [96, 216], xxhdpi: [144, 324], xxxhdpi: [192, 432] };
const round = (s) => Buffer.from(`<svg width="${s}" height="${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${s / 2}" fill="#fff"/></svg>`);
for (const [d, [icon, fg]] of Object.entries(sizes)) {
  const dir = `${res}/mipmap-${d}`;
  mkdirSync(dir, { recursive: true });
  await sharp(Buffer.from(svg)).resize(icon).png().toFile(`${dir}/ic_launcher.png`);
  await sharp(await sharp(Buffer.from(svg)).resize(icon).png().toBuffer()).composite([{ input: round(icon), blend: 'dest-in' }]).png().toFile(`${dir}/ic_launcher_round.png`);
  await sharp(Buffer.from(fgSvg)).resize(fg).png().toFile(`${dir}/ic_launcher_foreground.png`);
}
mkdirSync(`${res}/values`, { recursive: true });
writeFileSync(`${res}/values/ic_launcher_background.xml`, '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#25C862</color>\n</resources>\n');
console.log('ícones Android gerados');

// Splash screens: icon centered on the app background.
import { readdirSync, existsSync } from 'node:fs';
for (const d of readdirSync(res).filter((x) => x.startsWith('drawable'))) {
  const f = `${res}/${d}/splash.png`;
  if (!existsSync(f)) continue;
  const { width, height } = await sharp(f).metadata();
  const s = Math.round(Math.min(width, height) * 0.28);
  const corner = Buffer.from(`<svg width="${s}" height="${s}"><rect width="${s}" height="${s}" rx="${s * 0.23}" fill="#fff"/></svg>`);
  const logo = await sharp(Buffer.from(svg)).resize(s).composite([{ input: corner, blend: 'dest-in' }]).png().toBuffer();
  const out = await sharp({ create: { width, height, channels: 4, background: '#11161A' } }).composite([{ input: logo, gravity: 'center' }]).png().toBuffer();
  writeFileSync(f, out);
}
console.log('splash gerado');
