#!/usr/bin/env node
/**
 * The flight of the 3D layout as pictures, for browsers that give no WebGL2 (docs/layout.md): draws the real model along the camera path of
 * src/components/dashboard/layout3d/tour.ts and writes server/assets/layout3d/film.bin. Run it again after a change of the model or of the path:
 *   cd client && node scripts/layout3d/film.cjs            (then raise FILES_VERSION in LayoutBody.tsx)
 *   node scripts/layout3d/film.cjs --look 0,.5,1 --out <folder>   only some pictures, to look at
 * Playwright is not a dependency of the app: use a machine where `require('playwright')` works (CHROME = path of a browser). No server and no data needed.
 * film.bin = "FLM1" + length of the header (uint32) + header {w, h, n0, n, rooms, big: [offset, bytes][], small: [offset, bytes][]} + WebP pictures
 */
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { chromium } = require('playwright');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const ROOT = path.join(__dirname, '../..'), DIR = path.join(ROOT, '../server/assets/layout3d');
/** N pictures from one place to the next; the three places themselves are larger */
const W = 1280, H = 752, N0 = 96, N = 40, SMALL = .8, BIG = 1.6;
(async () => {
  const { createServer } = await import('vite'), vite = await createServer({ root: ROOT, server: { port: 5198, host: '127.0.0.1' }, logLevel: 'error' }); await vite.listen();
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await b.newPage(); page.setDefaultTimeout(600000); page.on('pageerror', (e) => console.error(e.message));
  await page.route('**/model/*', (r) => { const n = path.basename(new URL(r.request().url()).pathname); return r.fulfill({ body: n === 'layout.bin' ? zlib.gunzipSync(fs.readFileSync(path.join(DIR, n + '.gz'))) : fs.readFileSync(path.join(DIR, n)), contentType: n.endsWith('.webp') ? 'image/webp' : 'application/octet-stream' }); });
  await page.goto('http://127.0.0.1:5198/scripts/layout3d/film.html'); await page.waitForFunction(() => window.ready);
  const shoot = async (p, k, q) => Buffer.from((await page.evaluate((a) => window.shoot(...a), [p, W, H, k, q])).split(',')[1], 'base64');
  const look = arg('--look');
  if (look) { const out = arg('--out') || '.'; for (const [i, p] of look.split(',').entries()) fs.writeFileSync(path.join(out, `film-${String(i).padStart(2, '0')}.webp`), await shoot(+p, .5, .85)); }
  else {
    const big = [], small = []; for (let i = 0; i < 3; i++) big.push(await shoot(i, BIG, .8)); for (let i = 0; i <= N0 + 2 * N; i++) { small.push(await shoot(i < N0 ? i / N0 - 1 : (i - N0) / N, SMALL, .5)); process.stdout.write(`\r${i + 1} / ${N0 + 2 * N + 1}`); }
    let o = 0; const at = (l) => l.map((x) => { const r = [o, x.length]; o += x.length; return r; }), head = Buffer.from(JSON.stringify({ w: W, h: H, n0: N0, n: N, rooms: await page.evaluate(() => window.rooms), big: at(big), small: at(small) })), len = Buffer.alloc(4); len.writeUInt32LE(head.length);
    const all = Buffer.concat([Buffer.from('FLM1'), len, head, ...big, ...small]); fs.writeFileSync(path.join(DIR, 'film.bin'), all); console.log(`\nfilm.bin ${(all.length / 1e6).toFixed(1)} MB`);
  }
  await b.close(); await vite.close();
})().catch((e) => { console.error(e); process.exit(1); });
