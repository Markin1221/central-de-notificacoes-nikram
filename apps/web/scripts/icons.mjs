import sharp from 'sharp';
import { readFileSync } from 'node:fs';
const svg = readFileSync(new URL('./icon.svg', import.meta.url));
// maskable: shrink artwork into the 80% safe zone over the same background
const maskable = Buffer.from(svg.toString().replace('<rect width="1024" height="1024" fill="url(#bg)"/>', '<rect width="1024" height="1024" fill="url(#bg)"/><g transform="translate(102 102) scale(0.8)">').replace('</svg>', '</g></svg>'));
await sharp(svg).resize(192).png().toFile('public/icons/icon-192.png');
await sharp(svg).resize(512).png().toFile('public/icons/icon-512.png');
await sharp(maskable).resize(512).png().toFile('public/icons/icon-512-maskable.png');
await sharp(svg).resize(180).png().toFile('public/icons/apple-touch-icon.png');
console.log('icons ok');
