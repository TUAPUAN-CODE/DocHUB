"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.xwebConfigured = void 0;
exports.session = session;
const env_1 = require("../../config/env");
const http_1 = require("../../shared/http");
const client_1 = require("./client");
const xwebConfigured = () => !!(env_1.env.xweb.url && env_1.env.xweb.user && env_1.env.xweb.password);
exports.xwebConfigured = xwebConfigured;
let client = null;
/** The one session of this process: used by the XWEB pages and by the cold room report (modules/coldRoom). Every call keeps it alive. */
function session() {
    if (!(0, exports.xwebConfigured)())
        throw (0, http_1.badRequest)('ยังไม่ได้ตั้งค่า XWEB (XWEB_URL / XWEB_USER / XWEB_PASSWORD ใน .env ของ server)');
    client ??= new client_1.XwebClient({ ...env_1.env.xweb });
    client.look();
    return client;
}
//# sourceMappingURL=session.js.map