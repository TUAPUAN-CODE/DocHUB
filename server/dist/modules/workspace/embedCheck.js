"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.frameAncestorsAllows = frameAncestorsAllows;
exports.checkEmbeddable = checkEmbeddable;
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
/**
 * แอปลิงก์เว็บแสดงตรงกลาง Workspace ได้ไหม (แอดมินกดตรวจตอนเพิ่มแอป)
 * เว็บส่วนใหญ่ของ Microsoft / Google / GitHub / LINE ห้ามฝัง (X-Frame-Options / CSP frame-ancestors) → เปิดหน้าต่างแยก
 */
async function checkEmbeddable(raw) {
    const url = raw.trim();
    if (url.startsWith('/x/'))
        return { embeddable: true, reason: 'ระบบภายในที่ DocHUB ส่งต่อให้' };
    if (url.startsWith('/'))
        return { embeddable: true, reason: 'หน้าใน DocHUB' };
    let u;
    try {
        u = new URL(url);
    }
    catch {
        return { embeddable: null, reason: 'ลิงก์ไม่ถูกต้อง' };
    }
    if (u.protocol === 'http:') {
        // หน้า https แสดงหน้า http ข้างในไม่ได้ → DocHUB ส่งต่อให้ทาง /x/<host-port>/ : ตรวจแค่ว่าเครื่อง DocHUB ติดต่อได้
        try {
            const r = await fetch(u, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(8000) });
            void r.body?.cancel().catch(() => undefined);
            return { embeddable: true, reason: `ลิงก์ http ในวง LAN — DocHUB ส่งต่อให้ทาง /x/${(0, proxy_1.slugOfHost)(new URL(u.origin))}/ (เครื่อง DocHUB ติดต่อได้, ตอบ ${r.status}) · ถ้าหน้าว่าง แปลว่าระบบนั้นยังไม่รองรับการเปิดใต้ path ย่อย ให้ตั้งเป็นหน้าต่างแยก` };
        }
        catch (e) {
            return { embeddable: false, reason: `เครื่อง DocHUB ติดต่อ ${u.host} ไม่ได้ (${e.message}) — แสดงตรงกลางไม่ได้ ให้ตั้งเป็นหน้าต่างแยก (เปิดได้เฉพาะในวง LAN)` };
        }
    }
    if (u.protocol !== 'https:')
        return { embeddable: null, reason: 'รองรับเฉพาะลิงก์ https' };
    try {
        const r = await fetch(u, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'Mozilla/5.0 DocHUB-embed-check' } });
        void r.body?.cancel().catch(() => undefined);
        const xfo = (r.headers.get('x-frame-options') ?? '').toUpperCase();
        const ours = (() => { try {
            return env_1.env.publicUrl ? new URL(env_1.env.publicUrl).origin : '';
        }
        catch {
            return '';
        } })();
        const fa = frameAncestorsAllows(r.headers.get('content-security-policy') ?? '', ours);
        if (fa === false)
            return { embeddable: false, reason: 'เว็บนี้ห้ามฝังในเว็บอื่น (CSP frame-ancestors) — เปิดหน้าต่างแยก' };
        if (fa === null && (xfo.includes('DENY') || xfo.includes('SAMEORIGIN')))
            return { embeddable: false, reason: `เว็บนี้ห้ามฝังในเว็บอื่น (X-Frame-Options: ${xfo}) — เปิดหน้าต่างแยก` };
        return { embeddable: true, reason: fa ? 'เว็บนี้อนุญาตให้ DocHUB ฝัง' : 'ไม่พบคำสั่งห้ามฝัง — แสดงตรงกลางได้ (ถ้าต้องเข้าสู่ระบบของเว็บนั้น อาจยังต้องเปิดหน้าต่างแยก)' };
    }
    catch (e) {
        return { embeddable: null, reason: `ตรวจไม่ได้ (${e.message}) — เครื่อง DocHUB เข้าเว็บนี้ไม่ได้` };
    }
}
//# sourceMappingURL=embedCheck.js.map