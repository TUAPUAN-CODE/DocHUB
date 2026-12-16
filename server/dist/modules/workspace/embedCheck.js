"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.frameAncestorsAllows = frameAncestorsAllows;
exports.checkEmbeddable = checkEmbeddable;
const http_1 = __importDefault(require("http"));
const https_1 = __importDefault(require("https"));
const env_1 = require("../../config/env");
const proxy_1 = require("./proxy");
/** ส่วน frame-ancestors ของ CSP อนุญาตให้หน้าของเราฝังไหม (null = ไม่ได้กำหนด) */
function frameAncestorsAllows(csp, ourOrigin) {
    const d = csp.split(';').map((s) => s.trim()).find((s) => /^frame-ancestors\b/i.test(s));
    if (!d)
        return null;
    const src = d.split(/\s+/).slice(1).map((s) => s.toLowerCase());
    if (src.includes("'none'"))
        return false;
    if (src.includes('*'))
        return true;
    const o = ourOrigin.toLowerCase();
    return !!o && src.some((s) => s === o || (s.startsWith('https://*.') && o.endsWith(s.slice('https://*'.length))));
}
const isIpHost = (h) => /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.startsWith('[');
/** เปิดลิงก์จากเครื่อง DocHUB (ไม่ตามการเปลี่ยนทาง, ไม่อ่าน body) — insecure = ไม่ตรวจใบรับรอง (https ในวง LAN) */
function probe(u, insecure) {
    return new Promise((resolve, reject) => {
        const mod = u.protocol === 'https:' ? https_1.default : http_1.default;
        const req = mod.request(u, { method: 'GET', timeout: 8000, headers: { 'user-agent': 'Mozilla/5.0 DocHUB-embed-check' }, ...(insecure ? { rejectUnauthorized: false } : {}) }, (res) => {
            resolve({ status: res.statusCode ?? 0, headers: res.headers });
            res.destroy();
        });
        req.on('timeout', () => req.destroy(new Error('หมดเวลารอ 8 วินาที')));
        req.on('error', reject);
        req.end();
    });
}
/**
 * แอปลิงก์เว็บแสดงตรงกลาง Workspace ได้ไหม (แอดมินกดตรวจตอนเพิ่มแอป)
 *  - http:// และ https://<IP> (ใบรับรองของตัวเอง) → DocHUB ส่งต่อให้ทาง /x/… : ตรวจแค่ว่าเครื่อง DocHUB ติดต่อได้
 *  - https อื่น: ดู X-Frame-Options / CSP frame-ancestors — เว็บของ Microsoft / Google / GitHub / LINE ห้ามฝัง → หน้าต่างแยก
 */
async function checkEmbeddable(raw) {
    const url = raw.trim();
    if (url.startsWith('/x/'))
        return { embeddable: true, reason: 'ระบบภายในที่ DocHUB ส่งต่อให้', suggest: 'auto' };
    if (url.startsWith('/'))
        return { embeddable: true, reason: 'หน้าใน DocHUB', suggest: 'auto' };
    let u;
    try {
        u = new URL(url);
    }
    catch {
        return { embeddable: null, reason: 'ลิงก์ไม่ถูกต้อง' };
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:')
        return { embeddable: null, reason: 'รองรับเฉพาะลิงก์ http:// หรือ https://' };
    const via = `/x/${(0, proxy_1.slugOfHost)(new URL(u.origin))}/`;
    const blankHint = 'ถ้าแสดงแล้วหน้าว่าง แปลว่าระบบนั้นยังไม่รองรับการเปิดใต้ path ย่อย ให้ตั้งเป็นหน้าต่างแยก';
    // หน้า https แสดงหน้า http ข้างในไม่ได้ และใบรับรองของตัวเองบน IP ขึ้นคำเตือนที่กดผ่านในกรอบไม่ได้ → DocHUB ส่งต่อให้
    if (u.protocol === 'http:' || isIpHost(u.hostname)) {
        try {
            const r = await probe(u, true);
            const what = u.protocol === 'http:' ? 'ลิงก์ http ในวง LAN' : 'https บน IP (ใบรับรองของเครื่องนั้นเอง)';
            return { embeddable: true, suggest: 'auto', reason: `${what} — DocHUB ส่งต่อให้ทาง ${via} (เครื่อง DocHUB ติดต่อได้, ตอบ ${r.status}) · ${blankHint}` };
        }
        catch (e) {
            return { embeddable: false, suggest: 'window', reason: `เครื่อง DocHUB ติดต่อ ${u.host} ไม่ได้ (${e.message}) — แสดงตรงกลางไม่ได้ ให้ตั้งเป็นหน้าต่างแยก (เปิดได้เฉพาะเครื่องที่เข้าถึงระบบนั้นได้)` };
        }
    }
    let r;
    try {
        r = await probe(u, false);
    }
    catch (e) {
        const msg = e.message;
        if (/certificate|self[- ]signed|CERT_|unable to verify/i.test(msg))
            return { embeddable: null, suggest: 'proxy', reason: `ใบรับรองของเว็บนี้ไม่ผ่าน (${msg}) — ฝังตรงไม่ได้ เลือก "ผ่าน DocHUB" ให้ DocHUB ส่งต่อให้ทาง ${via}` };
        return { embeddable: null, reason: `ตรวจไม่ได้ (${msg}) — เครื่อง DocHUB เข้าเว็บนี้ไม่ได้ (เช่น อยู่ใน Tailscale / วง LAN อื่น) ถ้าเครื่องผู้ใช้เปิดได้ ลองเลือก "แสดงตรงกลาง" แล้วเปิดดูใน Workspace` };
    }
    const xfo = String(r.headers['x-frame-options'] ?? '').toUpperCase();
    const ours = (() => { try {
        return env_1.env.publicUrl ? new URL(env_1.env.publicUrl).origin : '';
    }
    catch {
        return '';
    } })();
    const fa = frameAncestorsAllows(String(r.headers['content-security-policy'] ?? ''), ours);
    const proxyHint = `ถ้าเป็นระบบของบริษัทเอง เลือก "ผ่าน DocHUB" (${via}) ให้แสดงตรงกลางได้`;
    if (fa === false)
        return { embeddable: false, suggest: 'window', reason: `เว็บนี้ห้ามฝังในเว็บอื่น (CSP frame-ancestors) — เปิดหน้าต่างแยก · ${proxyHint}` };
    if (fa === null && (xfo.includes('DENY') || xfo.includes('SAMEORIGIN')))
        return { embeddable: false, suggest: 'window', reason: `เว็บนี้ห้ามฝังในเว็บอื่น (X-Frame-Options: ${xfo}) — เปิดหน้าต่างแยก · ${proxyHint}` };
    return { embeddable: true, suggest: 'embed', reason: fa ? 'เว็บนี้อนุญาตให้ DocHUB ฝัง' : 'ไม่พบคำสั่งห้ามฝัง — แสดงตรงกลางได้ (ถ้าต้องเข้าสู่ระบบของเว็บนั้น อาจยังต้องเปิดหน้าต่างแยก)' };
}
//# sourceMappingURL=embedCheck.js.map