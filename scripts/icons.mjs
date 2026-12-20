// The home-screen icons (public/icons/), drawn from the page's own mark. Run once: node scripts/icons.mjs
import sharp from 'sharp';
const mark = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#0d0f14"/><g transform="translate(32 32) scale(${1 - pad}) translate(-32 -32)"><circle cx="32" cy="32" r="22" fill="#181b22" stroke="#e0a458" stroke-width="5"/><circle cx="32" cy="32" r="8.5" fill="#62e3c8"/></g></svg>`;
const make = (file, size, pad) => sharp(Buffer.from(mark(pad)), { density: 600 }).resize(size, size).png().toFile(`public/icons/${file}`);
await Promise.all([make('icon-192.png', 192, 0.08), make('icon-512.png', 512, 0.08), make('icon-maskable-512.png', 512, 0.3), make('apple-touch-icon.png', 180, 0.12)]);
console.log('icons written to public/icons/');
