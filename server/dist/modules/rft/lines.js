"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LineRegistry = exports.lineKey = exports.DEFAULT_LINES = exports.PLANT_OF_ID = exports.rftPkgOf = exports.normPkg = exports.RFT_PKG_OF_TYPE = exports.LINE_TYPES = void 0;
exports.mergeRegistry = mergeRegistry;
exports.LINE_TYPES = { 1: 'Cup', 2: 'Can', 3: 'Pouch', 12: 'Freeze Dry', 13: 'ไม่ทราบ Line', 14: 'Dollop' };
/** FD (12) and Dollop (14) are counted as Pouch in %RFT (owner's decision) */
exports.RFT_PKG_OF_TYPE = { 1: 'Cup', 2: 'Can', 3: 'Pouch', 12: 'Pouch', 14: 'Pouch' };
/** Spout / Sachet are Pouch (owner's decision 2026-12-22): older sheets / SAP digits may still say them */
const normPkg = (p) => (!p ? null : /^(spout|sachet)$/i.test(p.trim()) ? 'Pouch' : p);
exports.normPkg = normPkg;
/** container type of the %RFT pages: Can · Cup · Pouch (Spout / Sachet / Auto / Freeze Dry / Dollop lines are Pouch) */
const rftPkgOf = (l) => (0, exports.normPkg)(l.pkg) ?? (l.typeId ? exports.RFT_PKG_OF_TYPE[l.typeId] ?? null : null);
exports.rftPkgOf = rftPkgOf;
exports.PLANT_OF_ID = { 1: 'PF1', 2: 'PF2', 3: 'FD' };
const RAW = `Cup1,2,1,1|Cup2,3,1,1|Cup3,4,1,1|Cup4,5,1,1|Cup5,6,1,1|Cup6,7,1,2|Cup7,8,1,2|Cup9,9,1,1|Can F,16,2,1|Can K,17,2,1|Can P,18,2,2|Can R,19,2,2|Can T,20,2,2|Can U,21,2,2|Can Y,23,2,2|Can Z,24,2,2|Pouch PF2,33,3,2|Pouch Sachet,34,3,1|Pouch Spout 1,35,3,1|Cup10,43,1,1|Cup11,44,1,1|Cup12,45,1,1|Cup13,46,1,1|Can B,49,2,1|Can C,50,2,1|Can D,51,2,1|Can E,52,2,1|Can H,53,2,1|Can J,54,2,1|Cup8,55,1,1|Pouch PF1,69,3,1|Auto C,79,3,1|Auto D,80,3,1|Auto A,82,3,2|Auto B,83,3,1|Auto E,84,3,2|Pouch VS,85,3,1|Auto F,96,3,2|FD,97,12,2|Cup 14,98,1,1|Pouch Spout 2,99,3,1|Pouch Spout 3,100,3,1|Big Spout,103,3,2|Auto B+C,106,3,1|Auto C+D,108,3,1|Pouch Jerky,109,3,2|Dollop,111,3,2`;
// Plants: owner's list of 2026-12-16 (line_name / โรง) — FD, Big Spout, Pouch Jerky and Dollop are PF2; Auto C+D (C and D are both PF1) is PF1.
exports.DEFAULT_LINES = RAW.split('|').map((x) => {
    const [name, id, typeId, plantId] = x.split(',');
    return { id: +id, name, typeId: typeId ? +typeId : null, plantId: plantId ? +plantId : null };
});
/** "Can F" = "can-f" = "CAN  F." = "CanF" → "canf" ; "+" is kept ("Auto B+C") */
const lineKey = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9+฀-๿]/g, '');
exports.lineKey = lineKey;
/** "typo" = one inserted / deleted letter, or one wrong letter that is NOT the last character (the last character names the line: Can P ≠ Can Q) */
const typoOf = (a, b) => {
    if (a === b || Math.abs(a.length - b.length) > 1)
        return false;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i])
        i++;
    if (a.length === b.length)
        return i < a.length - 1 && a.slice(i + 1) === b.slice(i + 1);
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
};
/** other spellings used in the files */
/** "Pouch PF3" / "PF3" = the upper-floor pouch area of PF2 (the plant column of those rows says PF2, as does the ink-code module) */
const ALIASES = { freezedry: 'FD', pouchpf3: 'Pouch PF2', pf3: 'Pouch PF2' };
/** family names without a number */
const GROUPS = { spout: 'Pouch', pouchspout: 'Pouch' };
class LineRegistry {
    constructor(lines = exports.DEFAULT_LINES) {
        this.lines = lines;
        this.byKey = new Map();
        for (const l of lines)
            this.byKey.set((0, exports.lineKey)(l.name), l);
    }
    /** raw = text of the LINE column; hint = type word of the sheet ("Can" / "Cup" / "Pouch" / "Auto") for rows that hold only "F" or "Y" */
    resolve(raw, hint) {
        const none = (how, suggestion = null) => ({ how, line: null, suggestion, pkg: null, plant: null });
        const k = (0, exports.lineKey)(raw);
        if (!k)
            return none('empty');
        const done = (how, l) => ({
            how, line: l, suggestion: null, pkg: (0, exports.rftPkgOf)(l), plant: l.plantId ? exports.PLANT_OF_ID[l.plantId] ?? null : null,
        });
        const hit = this.byKey.get(k);
        if (hit)
            return done('exact', hit);
        const alias = ALIASES[k];
        if (alias) {
            const a = this.byKey.get((0, exports.lineKey)(alias));
            if (a)
                return done('exact', a);
        }
        for (const x of [...(Array.isArray(hint) ? hint : hint ? [hint] : []), 'Pouch']) { // Sachet / Spout 1 in a pouch file = Pouch Sachet / Pouch Spout 1
            const h = this.byKey.get((0, exports.lineKey)(x) + k);
            if (h)
                return done('hint', h);
        }
        if (GROUPS[k])
            return { how: 'group', line: null, suggestion: null, pkg: GROUPS[k], plant: null };
        if (k.length >= 5) {
            const c = [...this.byKey].filter(([key]) => typoOf(k, key)).map(([, l]) => l);
            if (c.length === 1)
                return none('near', c[0]); // two candidates = we cannot tell: unknown
        }
        return none('none');
    }
}
exports.LineRegistry = LineRegistry;
/** startup lines + lines given by DelayHUB / the settings sheet (the later one wins on the same name) */
function mergeRegistry(extra) {
    const m = new Map();
    for (const l of [...exports.DEFAULT_LINES, ...extra])
        m.set((0, exports.lineKey)(l.name), l);
    return new LineRegistry([...m.values()]);
}
//# sourceMappingURL=lines.js.map