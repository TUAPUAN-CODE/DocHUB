import { env } from '../../config/env';
import { badRequest } from '../../shared/http';
import { XwebClient } from './client';

export const xwebConfigured = () => !!(env.xweb.url && env.xweb.user && env.xweb.password);

let client: XwebClient | null = null;
/** The one session of this process: used by the XWEB pages and by the cold room report (modules/coldRoom). Every call keeps it alive. */
export function session(): XwebClient {
  if (!xwebConfigured()) throw badRequest('ยังไม่ได้ตั้งค่า XWEB (XWEB_URL / XWEB_USER / XWEB_PASSWORD ใน .env ของ server)');
  client ??= new XwebClient({ ...env.xweb });
  client.look();
  return client;
}
