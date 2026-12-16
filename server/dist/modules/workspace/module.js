"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.attachWorkspaceProxyUpgrade = exports.workspaceProxy = void 0;
const routes_1 = __importDefault(require("./routes"));
var proxy_1 = require("./proxy");
Object.defineProperty(exports, "workspaceProxy", { enumerable: true, get: function () { return proxy_1.workspaceProxy; } });
Object.defineProperty(exports, "attachWorkspaceProxyUpgrade", { enumerable: true, get: function () { return proxy_1.attachWorkspaceProxyUpgrade; } });
/** Workspace: แถบไอคอนซ้าย + ทุกโปรแกรมในหน้าเดียว (docs/WORKSPACE.md) */
exports.default = { router: routes_1.default };
//# sourceMappingURL=module.js.map