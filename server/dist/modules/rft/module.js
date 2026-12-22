"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const routes_1 = __importStar(require("./routes"));
const years_1 = require("./years");
const sapRaw_1 = require("./sapRaw");
const linePkg_1 = require("./linePkg");
const f3Daily_1 = require("./f3Daily");
/** RFT Report ITC-SK: the checker of the Excel sources (page "ตรวจข้อมูล RFT"); dashboards / import follow. */
exports.default = { router: routes_1.default, warm: routes_1.warmRftReport, ensureYears: async () => { await (0, linePkg_1.ensureLinePkg)(); const n = await (0, years_1.ensureRftYears)(); await (0, sapRaw_1.ensureSapRaw)(); await (0, f3Daily_1.ensureF3Daily)(); return n; } };
//# sourceMappingURL=module.js.map