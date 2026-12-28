"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.F3_DEF = exports.parseF3 = void 0;
const f3DailyPlan_1 = require("./f3DailyPlan");
var f3DailyPlan_2 = require("./f3DailyPlan");
Object.defineProperty(exports, "parseF3", { enumerable: true, get: function () { return f3DailyPlan_2.parseF3; } });
/** where the rows of "ยอดผลิตรายวัน F3QCPF02" are found (a top-level folder of its own, not under the RFT root) */
exports.F3_DEF = { root: f3DailyPlan_1.F3_FOLDER, key: 'f3', like: f3DailyPlan_1.F3_FILE_LIKE, sheet: f3DailyPlan_1.F3_SHEET, kind: 'daily', yearLike: (y) => `__-${y}` };
//# sourceMappingURL=f3Read.js.map