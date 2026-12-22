import router, { warmRftReport } from './routes';
import { ensureRftYears } from './years';
import { ensureSapRaw } from './sapRaw';
import { ensureLinePkg } from './linePkg';
import { ensureF3Daily } from './f3Daily';

/** RFT Report ITC-SK: the checker of the Excel sources (page "ตรวจข้อมูล RFT"); dashboards / import follow. */
export default { router, warm: warmRftReport, ensureYears: async () => { await ensureLinePkg(); const n = await ensureRftYears(); await ensureSapRaw(); await ensureF3Daily(); return n; } };
