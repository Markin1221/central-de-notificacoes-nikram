import sharp from 'sharp';
const svg = (pad) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#000"/><g transform="translate(${pad} ${pad}) scale(${(512 - pad * 2) / 512})"><path d="M256 72c-110 0-196 80-196 180 0 44 17 84 46 116l-22 82 88-30c26 12 55 18 84 18 110 0 196-80 196-186S366 72 256 72z" fill="#25D366"/><text x="256" y="320" font-family="Arial, sans-serif" font-size="210" font-weight="800" text-anchor="middle" fill="#002B12">C</text></g></svg>`);
await sharp(svg(24)).resize(192).png().toFile('public/icons/icon-192.png');
await sharp(svg(24)).resize(512).png().toFile('public/icons/icon-512.png');
await sharp(svg(96)).resize(512).png().toFile('public/icons/icon-512-maskable.png');
await sharp(svg(24)).resize(180).png().toFile('public/icons/apple-touch-icon.png');
console.log('icons ok');
