// Genera todos los archivos de marca desde un solo dibujo: node scripts/build-brand.mjs
import { createRequire } from 'node:module';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
const sharp = createRequire(`${realpathSync('apps/web/node_modules/next')}/package.json`)('sharp');
const C = { sign: '#ffe600', leaf: '#14613a', ink: '#1c2a21', tomato: '#e5371f', white: '#ffffff' };

const P = {
  card: 'M78 30 L424 4 L436 340 L94 352 Z',
  v: 'M138 122 C160 104 190 96 216 100 C224 142 236 178 252 214 C276 160 312 104 360 58 C376 62 390 74 396 90 C344 146 306 208 284 276 C266 290 236 290 220 278 C202 218 176 168 138 122Z',
  tomato: 'M256 318 C300 290 372 288 418 318 C468 352 468 426 424 466 C388 498 316 504 256 504 C196 504 124 498 88 466 C44 426 44 352 94 318 C140 288 212 290 256 318Z',
  calyx: 'M256 308 C290 294 334 294 368 312 C342 334 316 340 296 340 C304 358 304 376 296 396 C276 382 262 366 256 350 C250 366 236 382 216 396 C208 376 208 358 216 340 C196 340 170 334 144 312 C178 294 222 294 256 308Z',
};
const vPos = 'translate(21 -1) scale(.93)';
const symbol = `<path d="${P.card}" fill="${C.sign}"/><path transform="${vPos}" d="${P.v}" fill="${C.ink}"/><path d="${P.tomato}" fill="${C.tomato}"/><path d="${P.calyx}" fill="${C.leaf}"/>`;
/** Una tinta: la V y el tallo quedan calados y un filete separa el cartel del tomate. */
const mono = (color) => `<defs><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512"><path d="${P.card}" fill="#fff"/><path transform="${vPos}" d="${P.v}" fill="#000"/><path d="${P.tomato}" fill="#fff" stroke="#000" stroke-width="22" paint-order="stroke"/><path d="${P.calyx}" fill="#000"/></mask></defs><rect width="512" height="512" fill="${color}" mask="url(#m)"/>`;
/** Para 16 a 32 px: V más gruesa y tallo sin puntas. */
const small = `<path d="M60 20 L446 2 L452 340 L70 352 Z" fill="${C.sign}"/><path transform="translate(-22 -22) scale(1.05)" d="${P.v}" fill="${C.ink}" stroke="${C.ink}" stroke-width="14" stroke-linejoin="round"/><path transform="translate(-28 -16) scale(1.11 1.04)" d="${P.tomato}" fill="${C.tomato}"/><path d="M256 330 C300 304 350 306 384 326 C344 360 296 366 256 356 C216 366 168 360 128 326 C162 306 212 304 256 330Z" fill="${C.leaf}"/>`;

const { g, tagline } = JSON.parse(readFileSync('brand/letras.json', 'utf8'));
/** Nombre en trazos: V propia y el resto en Permanent Marker (licencia Apache 2.0). Alto de caja: 200. */
function word(color) {
  const s = 0.29; let x = 190; let d = '';
  for (const ch of 'eguitapp') { d += `<path transform="translate(${x.toFixed(1)} 196) scale(${s} -${s})" d="${g[ch].d}"/>`; x += g[ch].w * s + 5; }
  return { width: Math.ceil(x + 10), body: `<g fill="${color}"><path transform="translate(-96 -36) scale(.82)" d="${P.v}"/>${d}</g>` };
}
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;
const horizontal = (color, sym = symbol) => { const w = word(color); return svg(270 + w.width, 256, `<g transform="scale(.5)">${sym}</g><g transform="translate(262 34)">${w.body}</g>`); };
const vertical = (color, sym = symbol) => { const w = word(color); return svg(w.width, 850, `<g transform="translate(${(w.width - 614) / 2} 0) scale(1.2)">${sym}</g><g transform="translate(0 634)">${w.body}</g>`); };
const appIcon = (scale) => svg(512, 512, `<rect width="512" height="512" fill="${C.leaf}"/><g transform="translate(${256 - 256 * scale} ${256 - 254 * scale}) scale(${scale})">${symbol}</g>`);
const awning = (w, n, h) => Array.from({ length: n }, (_, i) => { const s = w / n; return i % 2 ? '' : `<path d="M${i * s} 0h${s}v${h}a${s / 2} ${s / 2} 0 0 1 -${s} 0z" fill="${C.leaf}"/>`; }).join('');
const scaled = (body, x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${body}</g>`;

const files = {
  'brand/simbolo.svg': svg(512, 512, symbol),
  'brand/simbolo-una-tinta.svg': svg(512, 512, mono(C.ink)),
  'brand/simbolo-blanco.svg': svg(512, 512, mono(C.white)),
  'brand/logo-horizontal.svg': horizontal(C.ink),
  'brand/logo-horizontal-sobre-verde.svg': horizontal(C.white),
  'brand/logo-horizontal-una-tinta.svg': horizontal(C.ink, mono(C.ink)),
  'brand/logo-vertical.svg': vertical(C.ink),
  'brand/icono-app.svg': appIcon(0.78),
  'brand/favicon.svg': svg(512, 512, small),
  'apps/web/src/app/icon.svg': svg(512, 512, small),
  'apps/web/public/marca/logo.svg': horizontal(C.ink),
  'apps/web/public/marca/logo-blanco.svg': horizontal(C.white),
  'apps/web/public/marca/logo-una-tinta.svg': horizontal(C.ink, mono(C.ink)),
};
for (const [f, s] of Object.entries(files)) writeFileSync(f, s);

const png = (s, w, h = w) => sharp(Buffer.from(s), { density: 200 }).resize(w, h, { fit: 'contain', background: '#0000' }).png().toBuffer();
const w = word(C.ink);
const share = svg(1200, 630, `<rect width="1200" height="630" fill="#fff"/>${awning(1200, 15, 44)}${scaled(symbol, 90, 150, 0.8)}${scaled(w.body, 540, 210, 560 / w.width)}`);
const sticker = svg(1000, 1000, `<circle cx="500" cy="500" r="500" fill="${C.leaf}"/>${scaled(symbol, 270, 130, 0.9)}${scaled(word(C.white).body, 210, 640, 580 / w.width)}`);
writeFileSync('brand/sello-caja.svg', sticker);
const shareText = share.replace('</svg>', `<path transform="translate(548 420) scale(${540 / tagline.w} -${540 / tagline.w})" d="${tagline.d}" fill="${C.ink}"/></svg>`);
const out = {
  'apps/web/src/app/apple-icon.png': [appIcon(0.8), 180], 'apps/web/public/icon-192.png': [appIcon(0.8), 192], 'apps/web/public/icon-512.png': [appIcon(0.8), 512],
  'apps/web/public/icon-maskable-512.png': [appIcon(0.62), 512], 'apps/web/src/app/opengraph-image.png': [shareText, 1200, 630],
  'brand/png/simbolo-1024.png': [files['brand/simbolo.svg'], 1024], 'brand/png/perfil-redes-1080.png': [appIcon(0.62), 1080],
  'brand/png/logo-horizontal-2000.png': [files['brand/logo-horizontal.svg'], 2000, 640], 'brand/png/sello-caja-1500.png': [sticker, 1500],
};
await Promise.all(Object.entries(out).map(async ([f, [s, ...z]]) => writeFileSync(f, await png(s, ...z))));

// favicon.ico: contenedor ICO con tres PNG
const sizes = [16, 32, 48]; const imgs = await Promise.all(sizes.map((z) => png(files['apps/web/src/app/icon.svg'], z)));
const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
imgs.forEach((b, i) => { const p = 6 + i * 16; head[p] = head[p + 1] = sizes[i]; head.writeUInt16LE(1, p + 4); head.writeUInt16LE(32, p + 6); head.writeUInt32LE(b.length, p + 8); head.writeUInt32LE(offset, p + 12); offset += b.length; });
writeFileSync('apps/web/src/app/favicon.ico', Buffer.concat([head, ...imgs]));
console.log('listo:', Object.keys(files).length + 1, 'svg,', Object.keys(out).length, 'png, favicon.ico');
