import router, { warmRftReport } from './routes';
import { ensureRftYears } from './years';

/** RFT Report ITC-SK: the checker of the Excel sources (page "ตรวจข้อมูล RFT"); dashboards / import follow. */
export default { router, warm: warmRftReport, ensureYears: ensureRftYears };
