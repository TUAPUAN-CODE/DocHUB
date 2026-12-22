import router, { warmRftReport } from './routes';
import { ensureRftYears } from './years';
import { ensureSapRaw } from './sapRaw';

/** RFT Report ITC-SK: the checker of the Excel sources (page "ตรวจข้อมูล RFT"); dashboards / import follow. */
export default { router, warm: warmRftReport, ensureYears: async () => { await ensureSapRaw(); return ensureRftYears(); } };
