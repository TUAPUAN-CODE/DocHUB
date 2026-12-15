"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectKind = detectKind;
exports.targetOf = targetOf;
const model_1 = require("./model");
const parse_1 = require("./parse");
const pad = (n) => String(n).padStart(2, '0');
/** which layout a file is, from its name (the page lets the user pick when the name says nothing) */
function detectKind(name) {
    if (/^F3PF/i.test(name.trim()))
        return 'daily';
    if (/quantity|sap/i.test(name))
        return 'sap';
    if (/IR-PD|NRFT.*WH|WH.*NRFT|load|ปิดฉลาก/i.test(name))
        return 'ir_wh';
    if (/NRFT|IR\s*LINE/i.test(name))
        return 'ir_line';
    return null;
}
/** the DocHUB file + sheet a source Excel goes to (one file per month) */
function targetOf(kind, name, plantHint, fileDate) {
    const per = fileDate ? { year: +fileDate.slice(0, 4), month: +fileDate.slice(5, 7) } : (0, parse_1.periodOfFileName)(name);
    if (!per)
        return null;
    const ym = `${per.year}-${pad(per.month)}`;
    if (kind === 'ir_line')
        return plantHint ? { file: (0, model_1.irLineFile)(plantHint, ym), sheet: 'IR QC Line' } : null;
    if (kind === 'ir_wh')
        return /IR-PD|ปิดฉลาก/i.test(name) ? { file: (0, model_1.irLabelFile)(ym), sheet: 'IR QC ปิดฉลาก' } : { file: (0, model_1.irLoadFile)(ym), sheet: 'IR QC Load' };
    if (kind === 'sap')
        return { file: `Product Quantity ${ym} SAP`, sheet: 'SAP' };
    return { file: `ยอดผลิตรายวัน ${ym}`, sheet: 'ยอดผลิตรายวัน' };
}
//# sourceMappingURL=naming.js.map