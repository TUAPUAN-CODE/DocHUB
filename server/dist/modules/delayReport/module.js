"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureColdDelayConnector = exports.runDelayBackfill = exports.ensureDelayConnector = void 0;
const routes_1 = __importDefault(require("./routes"));
var bootstrap_1 = require("./bootstrap");
Object.defineProperty(exports, "ensureDelayConnector", { enumerable: true, get: function () { return bootstrap_1.ensureDelayConnector; } });
Object.defineProperty(exports, "runDelayBackfill", { enumerable: true, get: function () { return bootstrap_1.runDelayBackfill; } });
var coldDelay_1 = require("./coldDelay");
Object.defineProperty(exports, "ensureColdDelayConnector", { enumerable: true, get: function () { return coldDelay_1.ensureColdDelayConnector; } });
/** DelayHUB's Delay report F3PFPF67 in DocHUB: connector set up from .env, Excel template proxy (PDF / Excel export: client/src/modules/delayReport). */
exports.default = { router: routes_1.default };
//# sourceMappingURL=module.js.map