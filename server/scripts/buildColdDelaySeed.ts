/**
 * Writes database/seed/delay_cold_storage.sql: the "Delay Cold Storage" file (sheet "QC Check", no rows) and its dashboard.
 * Structure only — the rows come from DelayHUB through the connector (src/modules/delayReport/coldDelay.ts).
 * No database needed: the INSERT statements are the ones of the exported seed delay_report_f3pfpf67.sql (scripts/exportSeedSql.ts),
 * with the records below. Ids come from the names, so running it again gives the same file.
 *
 *   npx ts-node --transpile-only scripts/buildColdDelaySeed.ts
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { COLD_COLS, COLD_DELETED, COLD_NAMES, COLD_ROOMS } from '../src/modules/delayReport/coldColumns';

const SEEDS = path.resolve(__dirname, '../../database/seed');
const AT = '2026-12-08T00:00:00.000';
const id = (name: string) => {
  const h = crypto.createHash('sha1').update(`delay-cold-storage:${name}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const FILE = id('file');
const SHEET = id('sheet');
const DASH = id('dashboard');
const USER = id('user'); // replaced by the first admin of the target database (the statements use @u for every *_by)
const col = (name: string) => {
  if (!COLD_COLS.some((c) => c.name === name)) throw new Error(`no column ${name}`);
  return id(`column:${name}`);
};

/* ---------- records ---------- */
const files = [{ file_id: FILE, file_name: COLD_NAMES.file, folder_id: id('folder'), description: 'วัตถุดิบที่ QC บันทึกสาเหตุ Delay ในห้องเย็น (ปุ่ม QC Check ของ DelayHUB) — ดึงจาก DelayHUB ทุก 10 นาที', icon: 'sheet', color: '#0EA5E9', status: 'active', created_by: USER, created_at: AT, updated_at: AT, is_deleted: false, deleted_at: null, deleted_by: null, delete_batch: null, pdf_templates: null, pdf_master_id: null, doc_type: null }];
const sheets = [{ sheet_id: SHEET, file_id: FILE, sheet_name: COLD_NAMES.sheet, sort_order: 0, tab_color: null, created_by: USER, created_at: AT, updated_at: AT, is_deleted: false, union_config: null, settings_json: null }];
const columns = COLD_COLS.map((c, i) => ({ column_id: col(c.name), sheet_id: SHEET, column_name: c.name, data_type: c.dataType, display_order: i, width: c.width, is_required: false, default_value: null, placeholder: null, validation_rule: c.dataType === 'float' ? JSON.stringify({ decimals: 2 }) : null, select_options: null, description: c.description ?? null, created_by: USER, created_at: AT, updated_at: AT, is_deleted: false, deleted_at: null }));
const dashboards = [{ dashboard_id: DASH, file_id: FILE, dashboard_name: COLD_NAMES.dashboard, layout_config: JSON.stringify({ width: 1280, height: 1608, gridSize: 8, snap: true }), background: JSON.stringify({ color: '#F4F6FB', imageUrl: null, fit: 'cover' }), sort_order: 0, created_by: USER, created_at: AT, updated_at: AT }];

const live = { columnId: col('การบันทึก'), mode: 'exclude', values: [COLD_DELETED] };
const count = [{ columnId: null, aggregation: 'count', label: 'จำนวน (ครั้ง)' }];
const ds = (x: string | null, extra: Record<string, unknown> = {}) => ({ sheetId: SHEET, xColumnId: x, xBucket: 'none', series: count, limit: 50, filters: [live], ...extra });

const ROOM_COLORS = ['#1552F0', '#16A34A', '#F59E0B', '#E5484D', '#8B5CF6', '#0EA5E9', '#EC4899', '#14B8A6'];
const colorByName = Object.fromEntries(COLD_ROOMS.map((r, i) => [r, ROOM_COLORS[i]]));

let z = 0;
const widget = (key: string, type: string, title: string, box: [number, number, number, number], config: Record<string, unknown>, dataSource: Record<string, unknown> | null, style: Record<string, unknown> = { showTitle: true }) => ({
  widget_id: id(`widget:${key}`), dashboard_id: DASH, widget_type: type, title, pos_x: box[0], pos_y: box[1], width: box[2], height: box[3], z_index: ++z, is_locked: false,
  config: JSON.stringify(config), style_config: JSON.stringify(style), data_source: dataSource ? JSON.stringify(dataSource) : null, created_at: AT, updated_at: AT,
});
const slicer = (key: string, column: string, x: number, w: number, config: Record<string, unknown>) =>
  widget(key, 'slicer', '', [x, 80, w, 96], { showLabel: true, targets: [], ...config }, ds(col(column), { filters: [] }), { showTitle: false });
const top5 = (key: string, column: string, title: string, label: string, x: number) =>
  widget(key, 'table', title, [x, 664, 296, 296], { decimals: 0, categoryLabel: label, showTotal: false },
    ds(col(column), { sort: 'value_desc', limit: 5, filters: [live, { columnId: col(column), op: 'not_empty' }] }));

const widgets = [
  widget('title', 'text', '', [24, 16, 1232, 56], { text: 'DELAY COLD STORAGE — วัตถุดิบที่ QC บันทึกสาเหตุ Delay ในห้องเย็น', fontSize: 24, fontWeight: 700, align: 'left', color: '#0F3FC4', valign: 'middle' }, null, { showTitle: false, bg: 'transparent', borderWidth: 0, shadow: 'none', padding: 4 }),
  slicer('date', 'วันที่', 24, 392, { mode: 'date', defaultPeriod: 'month', label: 'ช่วงวันที่' }),
  slicer('room', 'ห้องเย็น', 432, 264, { mode: 'dropdown_search', multi: true, label: 'ห้องเย็น', placeholder: 'ทุกห้อง' }),
  slicer('line', 'Line', 712, 248, { mode: 'dropdown_search', multi: true, label: 'Line', placeholder: 'ทุกไลน์' }),
  slicer('reason', 'สาเหตุ', 976, 280, { mode: 'dropdown_search', multi: true, label: 'สาเหตุ', placeholder: 'ทุกสาเหตุ' }),
  widget('chart', 'area', 'จำนวน Delay ต่อวัน แยกตามห้องเย็น', [24, 192, 1232, 456],
    { legend: true, grid: true, labels: false, decimals: 0, yMin: 0, curve: 'monotone', areaGradient: true, lineWidth: 2.5, colorByName },
    ds(col('วันที่'), { xBucket: 'monthday', groupByColumnId: col('ห้องเย็น'), groupValues: COLD_ROOMS, sort: 'x_asc' })),
  top5('top-rm', 'RM', 'Top 5 RM Delay', 'RM', 24),
  top5('top-code', 'Code', 'Top 5 Code Delay', 'Code', 336),
  top5('top-line', 'Line', 'Top 5 Line Delay', 'Line', 648),
  top5('top-reason', 'สาเหตุ', 'Top 5 สาเหตุ Delay', 'สาเหตุ', 960),
  widget('list', 'records', 'ข้อมูลทั้งหมด', [24, 976, 1232, 608], {
    cardStyle: 'table', titleColumnIds: [col('เวลาบันทึก')],
    fieldColumnIds: ['ห้องเย็น', 'RM', 'Code', 'Line', 'สาเหตุ', 'DCS (ชม.)', 'เกินมาตรฐาน (ชม.)', 'มาตรฐาน (ชม.)', 'สถานะ'].map(col),
    searchColumnIds: [], searchAll: true, showRev: false, sortColumnId: col('เวลาบันทึก'), sortDir: 'desc', alertColumnId: col('เกินมาตรฐาน (ชม.)'),
    pageSize: 50, placeholder: 'ค้นหา RM / Code / Line / สาเหตุ …', fontSize: 13,
  }, ds(null)),
];

/* ---------- SQL ---------- */
const template = fs.readFileSync(path.join(SEEDS, 'delay_report_f3pfpf67.sql'), 'utf8').replace(/\r\n/g, '\n');
const lit = (s: string) => `N'${s.replace(/'/g, "''")}'`;
/** the template's "INSERT INTO <table> … FROM OPENJSON(<records>) WITH (…) AS j;" with other records */
function insert(table: string, records: Record<string, unknown>[]) {
  const m = new RegExp(`-- ${table}: \\d+\\n(INSERT INTO ${table} [^\\n]*\\n[^\\n]*\\n)FROM OPENJSON\\(N'((?:[^']|'')*)'\\)(\\n[^\\n]*;)`).exec(template);
  if (!m) throw new Error(`template has no ${table}`);
  const keys = Object.keys(JSON.parse(m[2].replace(/''/g, "'"))[0]).sort().join();
  for (const r of records) if (Object.keys(r).sort().join() !== keys) throw new Error(`${table}: fields differ from the template`);
  return `-- ${table}: ${records.length}\n${m[1]}FROM OPENJSON(${lit(JSON.stringify(records))})${m[3]}`;
}
const head = template.slice(template.indexOf('DECLARE @u '), template.indexOf('\n\n\n'));
const sql = `-- DocHUB seed: "${COLD_NAMES.file}" — structure only, generated by server/scripts/buildColdDelaySeed.ts (do not edit by hand)
-- Inserted automatically at start-up (src/scripts/migrate.ts → applySeeds), once per database (table AppliedSeeds);
-- skipped when the file is already there. Folder: ${COLD_NAMES.folder} (re-used). The rows come from DelayHUB (modules/delayReport/coldDelay.ts).
SET NOCOUNT ON;
IF EXISTS (SELECT 1 FROM Files WHERE file_id IN ('${FILE}'))
   OR EXISTS (SELECT 1 FROM Files WHERE is_deleted = 0 AND file_name IN (${lit(COLD_NAMES.file)}))
BEGIN SELECT N'skipped (already there)' AS result; RETURN; END;

${head}

${[insert('Files', files), insert('Sheets', sheets), insert('Columns', columns), insert('Dashboards', dashboards), insert('DashboardWidgets', widgets)].join('\n\n')}

SELECT N'inserted' AS result;
`;
const out = path.join(SEEDS, 'delay_cold_storage.sql');
fs.writeFileSync(out, sql, 'utf8');
console.log(`✓ ${out} · columns ${columns.length} · widgets ${widgets.length}`);
