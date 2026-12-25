import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { ah, notFound } from '../../shared/http';

/**
 * GET /api/layout3d/:file — the model, its pictures and the still picture, only for signed-in users (the router is mounted after `authenticate`;
 * files under client/ would be readable by anyone). The page adds ?v=<version>, so a browser keeps a file until the version changes.
 */
export const ASSET_DIR = path.resolve(__dirname, '../../../assets/layout3d');
export const FILES: Record<string, { type: string; gzip?: boolean }> = {
  'layout.bin': { type: 'application/octet-stream', gzip: true },
  'floor.webp': { type: 'image/webp' }, 'floor-m.webp': { type: 'image/webp' }, 'signs.webp': { type: 'image/webp' }, 'steam.webp': { type: 'image/webp' }, 'still.webp': { type: 'image/webp' },
  ...Object.fromEntries(['a', 'n', 'b', 'k', 'm', 'l', 'c'].map((k) => [`land-${k}.webp`, { type: 'image/webp' }])), 'land.json': { type: 'application/json' },
  // the camera flight as video, for browsers without WebGL2
  'film.json': { type: 'application/json' }, ...Object.fromEntries(['0', '1', '2'].map((k) => [`film-${k}.webp`, { type: 'image/webp' }])), ...Object.fromEntries(['in', 'a', 'b', 'a-up', 'b-up'].map((k) => [`film-${k}.mp4`, { type: 'video/mp4' }])),
};

export const router = Router();
router.get('/layout3d/:file', ah(async (req, res) => {
  const f = Object.prototype.hasOwnProperty.call(FILES, req.params.file) ? FILES[req.params.file] : null;
  const p = f && path.join(ASSET_DIR, req.params.file + (f.gzip ? '.gz' : ''));
  if (!f || !p || !fs.existsSync(p)) throw notFound('ไม่พบไฟล์โมเดลผังโรงงาน');
  res.setHeader('Content-Type', f.type);
  if (f.gzip) res.setHeader('Content-Encoding', 'gzip'); // stored compressed; every browser that has WebGL2 reads gzip
  res.setHeader('Cache-Control', req.query.v ? 'private, max-age=31536000, immutable' : 'private, no-cache');
  res.sendFile(p, { cacheControl: false, dotfiles: 'allow' });
}));
