import type { DataSheetDef } from './data';
import { F3_FILE_LIKE, F3_FOLDER, F3_SHEET } from './f3DailyPlan';
export { parseF3 } from './f3DailyPlan';
/** where the rows of "ยอดผลิตรายวัน F3QCPF02" are found (a top-level folder of its own, not under the RFT root) */
export const F3_DEF: DataSheetDef = { root: F3_FOLDER, key: 'f3', like: F3_FILE_LIKE, sheet: F3_SHEET, kind: 'daily', yearLike: (y) => `__-${y}` };
