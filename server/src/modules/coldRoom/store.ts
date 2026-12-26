import { q, q1, T, Tx, withTx } from '../../config/db';
import { invalidateFolders } from '../../shared/permissions';
import { logger } from '../../shared/logger';
import { insertColumn } from '../../services/structure';
import { DEFAULTS, Settings } from './plan';
import { buildTemplate, COL, ColKey, COLUMNS, fileName, FOLDER, SHEET } from './template';

const lower = (s: unknown) => String(s).toLowerCase();

async function readKey<V>(key: string): Promise<V | null> {
  const r = await q1(`SELECT setting_value FROM SystemSettings WHERE setting_key = @k`, { k: key });
  try { return r ? (JSON.parse(r.setting_value) as V) : null; } catch { return null; }
}
async function writeKey(key: string, value: unknown, by: string, tx?: Tx) {
  await q(`MERGE SystemSettings WITH (HOLDLOCK) AS t USING (SELECT @k AS setting_key) AS s ON t.setting_key = s.setting_key
           WHEN MATCHED THEN UPDATE SET setting_value = @v, updated_by = @by, updated_at = SYSUTCDATETIME()
           WHEN NOT MATCHED THEN INSERT (setting_key, setting_value, updated_by) VALUES (@k, @v, @by);`, { k: key, v: T.text(JSON.stringify(value)), by: T.uuid(by) }, tx);
}

// ---- settings (rooms, targets, names …) edited on the page
const SETTINGS = 'coldRoomSettings';
export const getSettings = async (): Promise<Settings> => ({ ...DEFAULTS, ...((await readKey<Partial<Settings>>(SETTINGS)) ?? {}) });
export const saveSettings = (s: Settings, by: string) => writeKey(SETTINGS, s, by);

// ---- the folder and the file of each month
const FILES = 'coldRoomFiles';
export interface MonthFile { fileId: string; sheetId: string; cols: Record<ColKey, string> }
interface Saved { folderId: string; months: Record<string, MonthFile> }

export async function owner(): Promise<string | null> {
  const r = await q1(`SELECT TOP 1 u.user_id FROM Users u JOIN UserRoles ur ON ur.user_id = u.user_id JOIN Roles r ON r.role_id = ur.role_id
                      WHERE r.role_name IN (N'admin', N'root') AND u.is_active = 1 ORDER BY CASE r.role_name WHEN N'admin' THEN 0 ELSE 1 END, u.created_at`);
  return r ? String(r.user_id) : null;
}
export const monthFiles = async (): Promise<Record<string, MonthFile>> => (await readKey<Saved>(FILES))?.months ?? {};

async function ensureFolder(have: string | undefined, by: string): Promise<string> {
  const live = await q1(`SELECT TOP 1 folder_id FROM Folders WHERE is_deleted = 0 AND (folder_id = @id OR (parent_id IS NULL AND folder_name = @n)) ORDER BY CASE WHEN folder_id = @id THEN 0 ELSE 1 END, created_at`,
    { id: T.uuid(have ?? null), n: FOLDER });
  if (live) return lower(live.folder_id);
  const r = await q1(`INSERT INTO Folders (folder_name, parent_id, color, icon, description, created_by) OUTPUT inserted.folder_id VALUES (@n, NULL, N'#0891B2', N'folder', @d, @u)`,
    { n: FOLDER, d: T.text('รายงานการตรวจสอบอุณหภูมิห้องเย็น F3QCRM02 — ระบบอ่านค่าจาก XWEB แล้วบันทึกให้ทุก 4 ชั่วโมง 1 ไฟล์ต่อเดือน'), u: T.uuid(by) });
  invalidateFolders();
  return lower(r!.folder_id);
}

/** The file of a month: found again by its id (it may be renamed or moved), made when it is not there. Nothing is ever deleted or overwritten. */
export async function ensureMonth(month: string, by: string): Promise<MonthFile> {
  const saved = (await readKey<Saved>(FILES)) ?? { folderId: '', months: {} };
  const have = saved.months[month];
  if (have && await q1(`SELECT 1 AS x FROM Sheets s JOIN Files f ON f.file_id = s.file_id WHERE s.sheet_id = @s AND s.is_deleted = 0 AND f.is_deleted = 0`, { s: T.uuid(have.sheetId) })) return have;
  const folderId = await ensureFolder(saved.folderId || undefined, by);
  const made = await withTx(async (tx) => {
    const f = await q1(`INSERT INTO Files (file_name, folder_id, description, color, created_by) OUTPUT inserted.file_id VALUES (@n, @fo, @d, N'#0891B2', @u)`,
      { n: fileName(month), fo: T.uuid(folderId), d: T.text('ค่าจาก XWEB บันทึกอัตโนมัติทุก 4 ชั่วโมง (00 04 08 12 16 20 น.) · ส่งออก PDF ตามแบบฟอร์ม F3QCRM02'), u: T.uuid(by) }, tx);
    const s = await q1(`INSERT INTO Sheets (file_id, sheet_name, sort_order, created_by) OUTPUT inserted.sheet_id VALUES (@f, @n, 0, @u)`, { f: T.uuid(f!.file_id), n: SHEET, u: T.uuid(by) }, tx);
    const sheetId = lower(s!.sheet_id), cols = {} as Record<ColKey, string>;
    for (const [i, [key, dataType, width]] of COLUMNS.entries()) {
      cols[key] = lower((await insertColumn(tx, sheetId, {
        name: COL[key], dataType, width, isRequired: false,
        ...(dataType === 'float' ? { validation: { decimals: 1 } } : {}),
        ...(key === 'result' ? { options: [{ value: 'Pass', label: 'Pass', color: '#16A34A' }, { value: 'Not Pass', label: 'Not Pass', color: '#E5484D' }] } : {}),
      } as any, i, by))!.column_id);
    }
    await q(`UPDATE Files SET pdf_templates = @t WHERE file_id = @f`, { t: T.text(JSON.stringify([buildTemplate(sheetId, cols)])), f: T.uuid(f!.file_id) }, tx);
    const out: MonthFile = { fileId: lower(f!.file_id), sheetId, cols };
    await writeKey(FILES, { folderId, months: { ...saved.months, [month]: out } }, by, tx);
    return out;
  });
  logger.info(`F3QCRM02: สร้างไฟล์ "${fileName(month)}" แล้ว`);
  return made;
}

// ---- samples
export interface SampleRow { t: number; v: number | null; sp: number | null; defrost: boolean | null }
export async function addSample(roomKey: string, s: SampleRow) {
  await q(`IF NOT EXISTS (SELECT 1 FROM ColdRoomSamples WHERE room_key = @r AND sampled_at = @t)
             INSERT INTO ColdRoomSamples (room_key, sampled_at, temp, setpoint, defrost) VALUES (@r, @t, @v, @sp, @d)`,
    { r: roomKey, t: T.dt(new Date(s.t)), v: T.float(s.v), sp: T.float(s.sp), d: T.bit(s.defrost) });
}
export async function samplesOf(roomKey: string, from: number, to: number): Promise<SampleRow[]> {
  return (await q(`SELECT sampled_at, temp, setpoint, defrost FROM ColdRoomSamples WHERE room_key = @r AND sampled_at >= @a AND sampled_at <= @b ORDER BY sampled_at`,
    { r: roomKey, a: T.dt(new Date(from)), b: T.dt(new Date(to)) })).map((r: any) => ({ t: +new Date(r.sampled_at), v: r.temp ?? null, sp: r.setpoint ?? null, defrost: r.defrost ?? null }));
}
export const firstSample = async (roomKey: string): Promise<number | null> => {
  const r = await q1(`SELECT MIN(sampled_at) AS t FROM ColdRoomSamples WHERE room_key = @r`, { r: roomKey });
  return r?.t ? +new Date(r.t) : null;
};
/** the graph is kept a little over a year; the report itself is never touched */
export async function purgeSamples(days = 400): Promise<number> {
  let n = 0;
  for (let i = 0; i < 200; i++) {
    const r = await q1(`DELETE TOP (5000) FROM ColdRoomSamples WHERE sampled_at < DATEADD(DAY, @d, SYSUTCDATETIME()); SELECT @@ROWCOUNT AS n`, { d: T.int(-days) });
    n += Number(r?.n ?? 0);
    if (!r?.n) break;
  }
  return n;
}
