"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadRegistry = loadRegistry;
const safeFetch_1 = require("../connectors/safeFetch");
const logger_1 = require("../../shared/logger");
const lines_1 = require("./lines");
const linePkg_1 = require("./linePkg");
let cache = null;
async function fromDelayHub() {
    const base = String(process.env.DELAYHUB_URL ?? '').replace(/\/+$/, '').replace(/\/api$/, '');
    const key = String(process.env.DELAYHUB_EXPORT_KEY ?? '');
    if (!base || !key)
        return { at: Date.now(), lines: [], state: 'off', count: 0 };
    try {
        const r = await (0, safeFetch_1.safeFetch)(`${base}/api/export/lines`, { headers: { 'x-export-key': key } });
        if (r.status !== 200)
            throw new Error(`DelayHUB ตอบ ${r.status}`);
        const j = JSON.parse(r.body.toString('utf8'));
        const lines = (j.rows ?? []).filter((x) => x?.line_name).map((x) => ({ id: Number(x.line_id), name: String(x.line_name), typeId: x.line_type_id ?? null, plantId: x.plant_id ?? null }));
        return { at: Date.now(), lines, state: 'ok', count: lines.length };
    }
    catch (e) {
        logger_1.logger.warn(`RFT: อ่านไลน์จาก DelayHUB ไม่สำเร็จ — ${e.message}`);
        return { at: Date.now(), lines: [], state: 'error', count: 0, error: e.message };
    }
}
let asking = null;
async function loadRegistry() {
    // one DelayHUB call at a time: the report page sends several requests at once and each used to ask (and log a failure) by itself
    if (!cache || Date.now() - cache.at > 10 * 60_000) {
        asking ??= fromDelayHub().finally(() => { asking = null; });
        cache = await asking;
    }
    const got = cache;
    const master = await (0, linePkg_1.readLinePkg)().catch(() => null);
    const fromSheet = master?.lines ?? [];
    return {
        registry: (0, lines_1.mergeRegistry)([...got.lines, ...fromSheet]),
        sources: { startup: lines_1.DEFAULT_LINES.length, delayhub: got.state, delayhubCount: got.count, delayhubError: got.error, sheet: master ? 'ok' : 'missing', sheetCount: fromSheet.length },
    };
}
//# sourceMappingURL=registry.js.map