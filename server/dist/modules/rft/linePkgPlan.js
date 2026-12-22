"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pkgOfLineName = exports.OWNER_LINES = exports.PLANT_CHOICES = exports.PKG_CHOICES = exports.LINE_PKG_COL = exports.LINE_PKG_SHEET = exports.LINE_PKG_FILE = exports.LINE_PKG_FOLDER = void 0;
exports.defaultLinePkgRows = defaultLinePkgRows;
/**
 * The master list of lines: folder "Line / PKG" (outermost) › file "Line / PKG" › sheet "ไลน์" (owner's request 2026-12-22).
 * One row per line: name · Packaging (Cup / Can / Pouch) · Plant (PF1 / PF2). Every Line drop-down of the RFT sheets (IR, WH, the daily production file)
 * takes its choices from here, and the daily production file fills Packaging + Plant from it when the Line is picked.
 * Pure helpers (no database) — linePkg.ts does the database work.
 */
const lines_1 = require("./lines");
exports.LINE_PKG_FOLDER = 'Line / PKG';
exports.LINE_PKG_FILE = 'Line / PKG';
exports.LINE_PKG_SHEET = 'ไลน์';
exports.LINE_PKG_COL = { name: 'ชื่อไลน์', pkg: 'Packaging', plant: 'โรง' };
exports.PKG_CHOICES = ['Cup', 'Can', 'Pouch'];
exports.PLANT_CHOICES = ['PF1', 'PF2'];
/** the lines of the owner's list of 2026-12-22, in his order (Spout / Sachet / Auto / FD / Dollop … are all Pouch) */
exports.OWNER_LINES = ['Cup1', 'Cup2', 'Cup3', 'Cup4', 'Cup5', 'Cup6', 'Cup7', 'Cup9', 'Can F', 'Can K', 'Can P', 'Can R', 'Can T', 'Can U', 'Can Y', 'Can Z',
    'Pouch PF2', 'Pouch Sachet', 'Pouch Spout 1', 'Cup10', 'Cup11', 'Cup12', 'Cup13', 'Can B', 'Can C', 'Can D', 'Can E', 'Can H', 'Can J', 'Cup8', 'Pouch PF1',
    'Auto C', 'Auto D', 'Auto A', 'Auto B', 'Auto E', 'Pouch VS', 'Auto F', 'Freeze Dry', 'Cup 14', 'Pouch Spout 2', 'Pouch Spout 3', 'Big Spout', 'Pouch Jerky', 'Dollop'];
/** Cup… → Cup · Can… → Can · everything else (Pouch / Auto / Spout / Sachet / Freeze Dry / Dollop) → Pouch */
const pkgOfLineName = (name) => (/^cup/i.test(name) ? 'Cup' : /^can\b/i.test(name) ? 'Can' : 'Pouch');
exports.pkgOfLineName = pkgOfLineName;
/** the plant comes from the start-up registry (the owner's list of 2026-12-16): "Freeze Dry" is the line "FD" there */
function defaultLinePkgRows() {
    const byName = new Map(lines_1.DEFAULT_LINES.map((l) => [l.name.toLowerCase(), l]));
    return exports.OWNER_LINES.map((name) => {
        const l = byName.get(name === 'Freeze Dry' ? 'fd' : name.toLowerCase());
        return { name, pkg: (0, exports.pkgOfLineName)(name), plant: l?.plantId === 1 ? 'PF1' : 'PF2' };
    });
}
//# sourceMappingURL=linePkgPlan.js.map