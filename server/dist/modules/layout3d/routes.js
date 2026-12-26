"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.router = exports.FILES = exports.ASSET_DIR = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const express_1 = require("express");
const http_1 = require("../../shared/http");
/**
 * GET /api/layout3d/:file — the model, its pictures and the still picture, only for signed-in users (the router is mounted after `authenticate`;
 * files under client/ would be readable by anyone). The page adds ?v=<version>, so a browser keeps a file until the version changes.
 */
exports.ASSET_DIR = path_1.default.resolve(__dirname, '../../../assets/layout3d');
exports.FILES = {
    'layout.bin': { type: 'application/octet-stream', gzip: true },
    'floor.webp': { type: 'image/webp' }, 'floor-m.webp': { type: 'image/webp' }, 'signs.webp': { type: 'image/webp' }, 'steam.webp': { type: 'image/webp' }, 'still.webp': { type: 'image/webp' },
    ...Object.fromEntries(['a', 'n', 'b', 'k', 'm', 'l', 'c'].map((k) => [`land-${k}.webp`, { type: 'image/webp' }])), 'land.json': { type: 'application/json' },
    // the camera flight as video, for browsers without WebGL2
    'film.json': { type: 'application/json' }, ...Object.fromEntries(['0', '1', '2'].map((k) => [`film-${k}.webp`, { type: 'image/webp' }])), ...Object.fromEntries(['in', 'a', 'b', 'a-up', 'b-up'].map((k) => [`film-${k}.mp4`, { type: 'video/mp4' }])),
};
exports.router = (0, express_1.Router)();
exports.router.get('/layout3d/:file', (0, http_1.ah)(async (req, res) => {
    const f = Object.prototype.hasOwnProperty.call(exports.FILES, req.params.file) ? exports.FILES[req.params.file] : null;
    const p = f && path_1.default.join(exports.ASSET_DIR, req.params.file + (f.gzip ? '.gz' : ''));
    if (!f || !p || !fs_1.default.existsSync(p))
        throw (0, http_1.notFound)('ไม่พบไฟล์โมเดลผังโรงงาน');
    res.setHeader('Content-Type', f.type);
    if (f.gzip)
        res.setHeader('Content-Encoding', 'gzip'); // stored compressed; every browser that has WebGL2 reads gzip
    res.setHeader('Cache-Control', req.query.v ? 'private, max-age=31536000, immutable' : 'private, no-cache');
    res.sendFile(p, { cacheControl: false, dotfiles: 'allow' });
}));
//# sourceMappingURL=routes.js.map