"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const routes_1 = __importDefault(require("./routes"));
const recorder_1 = require("./recorder");
/** F3QCRM02 cold room temperature report: XWEB → one row per room every 4 hours, defrost told apart from a real problem (docs/COLD_ROOM.md) */
exports.default = { router: routes_1.default, start: recorder_1.startColdRoom };
//# sourceMappingURL=module.js.map