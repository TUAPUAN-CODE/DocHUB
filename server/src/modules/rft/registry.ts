import { safeFetch } from '../connectors/safeFetch';
import { logger } from '../../shared/logger';
import { sheetObjects } from './data';
import { DEFAULT_LINES, LINE_TYPES, LineDef, LineRegistry, mergeRegistry, PLANT_OF_ID } from './lines';
import { RFT_NAMES } from './model';

/**
 * The lines in use = start-up list + lines of DelayHUB (GET /api/export/lines, .env DELAYHUB_URL / DELAYHUB_EXPORT_KEY) + the sheet
 * "ไลน์" of the file "RFT ตั้งค่า" (the last one wins on the same name, so the factory can correct a line by hand).
 */
export interface RegistryInfo { registry: LineRegistry; sources: { startup: number; delayhub: 'off' | 'ok' | 'error'; delayhubCount: number; delayhubError?: string; sheet: 'missing' | 'ok'; sheetCount: number } }

const TYPE_ID = new Map(Object.entries(LINE_TYPES).map(([id, n]) => [n, +id]));
const PLANT_ID = new Map(Object.entries(PLANT_OF_ID).map(([id, n]) => [n, +id]));
type Fetched = { at: number; lines: LineDef[]; state: RegistryInfo['sources']['delayhub']; count: number; error?: string };
let cache: Fetched | null = null;

async function fromDelayHub(): Promise<Fetched> {
  const base = String(process.env.DELAYHUB_URL ?? '').replace(/\/+$/, '').replace(/\/api$/, '');
  const key = String(process.env.DELAYHUB_EXPORT_KEY ?? '');
  if (!base || !key) return { at: Date.now(), lines: [], state: 'off', count: 0 };
  try {
    const r = await safeFetch(`${base}/api/export/lines`, { headers: { 'x-export-key': key } });
    if (r.status !== 200) throw new Error(`DelayHUB ตอบ ${r.status}`);
    const j = JSON.parse(r.body.toString('utf8'));
    const lines: LineDef[] = (j.rows ?? []).filter((x: any) => x?.line_name).map((x: any) => ({ id: Number(x.line_id), name: String(x.line_name), typeId: x.line_type_id ?? null, plantId: x.plant_id ?? null }));
    return { at: Date.now(), lines, state: 'ok', count: lines.length };
  } catch (e) {
    logger.warn(`RFT: อ่านไลน์จาก DelayHUB ไม่สำเร็จ — ${(e as Error).message}`);
    return { at: Date.now(), lines: [], state: 'error', count: 0, error: (e as Error).message };
  }
}

let asking: Promise<Fetched> | null = null;
export async function loadRegistry(): Promise<RegistryInfo> {
  // one DelayHUB call at a time: the report page sends several requests at once and each used to ask (and log a failure) by itself
  if (!cache || Date.now() - cache.at > 10 * 60_000) {
    asking ??= fromDelayHub().finally(() => { asking = null; });
    cache = await asking;
  }
  const got: Fetched = cache;
  const sheetRows = await sheetObjects(RFT_NAMES.settingsFile, 'ไลน์').catch(() => null);
  const fromSheet: LineDef[] = (sheetRows ?? []).filter((r) => String(r['ชื่อไลน์'] ?? '').trim()).map((r) => ({
    id: Number(r['line_id']) || 0, name: String(r['ชื่อไลน์']).trim(), typeId: TYPE_ID.get(String(r['ประเภท'] ?? '')) ?? null,
    plantId: PLANT_ID.get(String(r['โรง'] ?? '')) ?? null, pkg: r['นับเป็น PKG'] ? String(r['นับเป็น PKG']) : null,
  }));
  return {
    registry: mergeRegistry([...got.lines, ...fromSheet]),
    sources: { startup: DEFAULT_LINES.length, delayhub: got.state, delayhubCount: got.count, delayhubError: got.error, sheet: sheetRows ? 'ok' : 'missing', sheetCount: fromSheet.length },
  };
}
