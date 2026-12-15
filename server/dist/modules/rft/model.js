"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.irLabelFile = exports.irLoadFile = exports.irLineFile = exports.normYN = exports.normShift = exports.normPlant = exports.pkgOfMaterial = exports.PKG_TYPES = exports.PKG_DIGITS = exports.IR_PREFIX_DEFAULTS = exports.IR_TEMPLATE = exports.PLANTS = exports.RFT_NAMES = void 0;
/**
 * RFT Report ITC-SK — shared constants: folder names, IR number prefixes, PKG digit table, column lists of the Excel layouts.
 * The IR prefix table and the PKG table below are only the START-UP values: they are written once into the editable sheets
 * "ตั้งค่าเลข IR" / "PKG Digit" of the file "RFT ตั้งค่า" and are changed there afterwards (not here).
 */
exports.RFT_NAMES = {
    root: 'RFT Report ITC-SK',
    pf1: 'PF1',
    pf2: 'PF2',
    wh: 'WH Load',
    sap: 'Quantity SAP',
    /** folder of the monthly IR files: IR QC DATA / IR LINE / PF1 | PF2 / <ปี> / <เดือน>, IR QC DATA / IR Load | IR ปิดฉลาก / <ปี> / <เดือน> */
    irData: 'IR QC DATA',
    irLine: 'IR LINE',
    irLoad: 'IR Load',
    irLabel: 'IR ปิดฉลาก',
    settingsFile: 'RFT ตั้งค่า',
    irSheet: 'ตั้งค่าเลข IR',
    pkgSheet: 'PKG Digit',
    targetSheet: 'Target',
};
exports.PLANTS = ['PF1', 'PF2'];
/** Running numbers: {PREFIX}-{YYMMDD}-{SEQ:3}, YYMMDD = report date, restarts every day for each prefix (PF1 / PF2 never share a prefix) */
exports.IR_TEMPLATE = '{PREFIX}-{YYMMDD}-{SEQ:3}';
/** Area -> prefix, as seen in the IR log of 2025-26 (1st letter C = PF2, P / T = PF1; letters 2-3 = area). Editable in the settings sheet. */
exports.IR_PREFIX_DEFAULTS = [
    { plant: 'PF1', area: 'Seal', prefix: 'PSL', note: 'Cup 1-3, 11 / Pouch / Spout' },
    { plant: 'PF1', area: 'Seal', prefix: 'TSL', note: 'Cup 12-13 / Can / Sachet / Auto' },
    { plant: 'PF1', area: 'Seam', prefix: 'TSM', note: 'Can' },
    { plant: 'PF1', area: 'Store', prefix: 'PST', note: 'Cup / Spout' },
    { plant: 'PF1', area: 'Store', prefix: 'TST', note: 'Can / Pouch' },
    { plant: 'PF1', area: 'Retort', prefix: 'PRE', note: 'Cup / Spout' },
    { plant: 'PF1', area: 'Retort', prefix: 'TRE', note: 'Can / Pouch / Sachet' },
    { plant: 'PF1', area: 'Packing', prefix: 'PPF', note: 'Cup / Spout' },
    { plant: 'PF1', area: 'Packing', prefix: 'TPF', note: 'Can / Pouch / Sachet' },
    { plant: 'PF2', area: 'Seal', prefix: 'CSL', note: 'Cup / Pouch / Sachet' },
    { plant: 'PF2', area: 'Seal', prefix: 'CSE', note: 'Pouch' },
    { plant: 'PF2', area: 'Seam', prefix: 'CSM', note: 'Can' },
    { plant: 'PF2', area: 'Store', prefix: 'CST', note: 'ทุก PKG' },
    { plant: 'PF2', area: 'Retort', prefix: 'CRE', note: 'ทุก PKG' },
    { plant: 'PF2', area: 'Packing', prefix: 'CPF', note: 'Can / Cup / Sachet' },
    { plant: 'PF2', area: 'Packing', prefix: 'CPK', note: 'Pouch' },
];
/** digit 12 of the SAP material code -> container type (sheet "Packaging Digit" of the Power BI report) */
exports.PKG_DIGITS = {
    '7': 'Can', '8': 'Can', I: 'Can', U: 'Can', L: 'Can', N: 'Can', S: 'Can', '9': 'Can', V: 'Can', Q: 'Can', Y: 'Can',
    A: 'Cup', D: 'Cup', E: 'Cup', P: 'Pouch', X: 'Pouch', '0': 'Pouch', '1': 'Pouch',
    B: 'Sachet', '3': 'Sachet', C: 'Spout', J: 'Glass Jar', T: 'Tray', O: 'Other',
};
exports.PKG_TYPES = ['Can', 'Cup', 'Pouch', 'Spout', 'Sachet'];
const pkgOfMaterial = (material, table = exports.PKG_DIGITS) => {
    const m = String(material ?? '').trim();
    return m.length >= 12 ? table[m[11].toUpperCase()] ?? null : null;
};
exports.pkgOfMaterial = pkgOfMaterial;
const normPlant = (v) => {
    const s = String(v ?? '').replace(/\s+/g, '').toUpperCase();
    return s || null;
};
exports.normPlant = normPlant;
const normShift = (v) => {
    const s = String(v ?? '').replace(/\s+/g, '').toUpperCase();
    if (!s)
        return null;
    return s === 'D/S' ? 'DS' : s === 'N/S' ? 'NS' : s;
};
exports.normShift = normShift;
/** y / n typed in any case, with spaces */
const normYN = (v) => {
    const s = String(v ?? '').trim().toUpperCase();
    return s === 'Y' ? 'Y' : s === 'N' ? 'N' : null;
};
exports.normYN = normYN;
/** names of the monthly files (ym = yyyy-MM) — data.ts finds them by these prefixes, buildRft.ts creates them */
const irLineFile = (plant, ym) => `IR LINE ${plant} ${ym}`;
exports.irLineFile = irLineFile;
const irLoadFile = (ym) => `IR Load ${ym}`;
exports.irLoadFile = irLoadFile;
const irLabelFile = (ym) => `IR ปิดฉลาก ${ym}`;
exports.irLabelFile = irLabelFile;
//# sourceMappingURL=model.js.map