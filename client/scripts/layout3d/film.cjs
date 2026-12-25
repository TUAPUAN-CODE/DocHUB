#!/usr/bin/env node
/**
 * The flight of the 3D layout as video, for browsers that give no WebGL2 (docs/layout.md): draws the real model along the camera path of
 * src/components/dashboard/layout3d/tour.ts (CLIPS) and writes server/assets/layout3d/film-*.mp4, film-{0,1,2}.webp and film.json.
 * Run it again after a change of the model or of the path:
 *   cd client && node scripts/layout3d/film.cjs --frames <folder>   (then raise FILES_VERSION in LayoutBody.tsx); pictures already in the folder are kept, so it can go on after a stop
 *   node scripts/layout3d/film.cjs --look 0,.5,1 --out <folder>     only some pictures, to look at
 * Playwright is not a dependency of the app: use a machine where `require('playwright')` works (CHROME = path of a browser), and ffmpeg with libx264. No server and no data needed.
 */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const ROOT = path.join(__dirname, '../..'), DIR = path.join(ROOT, '../server/assets/layout3d');
/** the window the camera is set up for; video and still pictures are SIZE and BIG times as large */
const W = 1280, H = 752, SIZE = 1.5, BIG = 2;
(async () => {
  const { createServer } = await import('vite'), vite = await createServer({ root: ROOT, server: { port: 5198, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' }); await vite.listen();
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await b.newPage(); page.setDefaultTimeout(600000); page.on('pageerror', (e) => console.error(e.message));
  await page.route('**/model/*', (r) => { const n = path.basename(new URL(r.request().url()).pathname); return r.fulfill({ body: n === 'layout.bin' ? zlib.gunzipSync(fs.readFileSync(path.join(DIR, n + '.gz'))) : fs.readFileSync(path.join(DIR, n)), contentType: n.endsWith('.webp') ? 'image/webp' : 'application/octet-stream' }); });
  await page.goto('http://127.0.0.1:5198/scripts/layout3d/film.html'); await page.waitForFunction(() => window.ready);
  const shoot = async (p, k, type, q) => Buffer.from((await page.evaluate((a) => window.shoot(...a), [p, W, H, k, type, q])).split(',')[1], 'base64');
  const look = arg('--look'), out = arg('--frames') || arg('--out') || '.', t0 = Date.now();
  if (look) { for (const [i, p] of look.split(',').entries()) fs.writeFileSync(path.join(out, `film-${String(i).padStart(2, '0')}.jpg`), await shoot(+p, SIZE, 'image/jpeg', .92)); console.log((Date.now() - t0) / 1000, 's'); }
  else {
    const { clips, fps, rooms } = await page.evaluate(() => ({ clips: window.clips, fps: window.fps, rooms: window.rooms }));
    for (let i = 0; i < 3; i++) fs.writeFileSync(path.join(DIR, `film-${i}.webp`), await shoot(i, BIG, 'image/webp', .86));
    for (const name of ['in', 'a', 'b']) {
      const n = Math.round(clips[name][2] * fps), d = path.join(out, name); fs.mkdirSync(d, { recursive: true });
      for (let i = 0; i <= n; i++) { const f = path.join(d, String(i).padStart(4, '0') + '.jpg'); if (fs.existsSync(f)) continue; const p = await page.evaluate(([c, t]) => window.place(c, t), [name, i / fps]), pic = await shoot(p, SIZE, 'image/jpeg', .97); fs.writeFileSync(f + '.part', pic); fs.renameSync(f + '.part', f); if (i % 20 === 0) console.log(name, i, '/', n, Math.round((Date.now() - t0) / 1000), 's'); }
      for (const up of name === 'in' ? [''] : ['', '-up']) execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(fps), '-i', path.join(d, '%04d.jpg'), '-vf', `${up ? 'reverse,' : ''}scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p`, '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '20', '-maxrate', '14M', '-bufsize', '14M', '-g', '30', '-bf', '2', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', '-an', path.join(DIR, `film-${name}${up}.mp4`)]);
    }
    fs.writeFileSync(path.join(DIR, 'film.json'), JSON.stringify({ w: W, h: H, rooms })); for (const f of fs.readdirSync(DIR).filter((f) => f.startsWith('film'))) console.log(f, Math.round(fs.statSync(path.join(DIR, f)).size / 1024), 'kB');
  }
  await b.close(); await vite.close();
})().catch((e) => { console.error(e); process.exit(1); });
