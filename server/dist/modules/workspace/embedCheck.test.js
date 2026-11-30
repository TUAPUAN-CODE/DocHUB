"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const embedCheck_1 = require("./embedCheck");
(0, node_test_1.default)('frame-ancestors: none / self / list / wildcard', () => {
    const o = 'https://dochub.example.com';
    strict_1.default.equal((0, embedCheck_1.frameAncestorsAllows)("default-src 'self'", o), null);
    strict_1.default.equal((0, embedCheck_1.frameAncestorsAllows)("frame-ancestors 'none'", o), false);
    strict_1.default.equal((0, embedCheck_1.frameAncestorsAllows)("frame-ancestors 'self'", o), false);
    strict_1.default.equal((0, embedCheck_1.frameAncestorsAllows)("frame-ancestors 'self' https://dochub.example.com", o), true);
    strict_1.default.equal((0, embedCheck_1.frameAncestorsAllows)("frame-ancestors https://*.example.com", o), true);
    strict_1.default.equal((0, embedCheck_1.frameAncestorsAllows)('frame-ancestors *', o), true);
});
//# sourceMappingURL=embedCheck.test.js.map