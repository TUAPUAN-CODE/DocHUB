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
const CANVAS = { width: 1280, height: 2784, gridSize: 8, snap: true };
const BACKGROUND = { color: '#F1F4F8', imageUrl: null, fit: 'cover' };
const dashboards = [{ dashboard_id: DASH, file_id: FILE, dashboard_name: COLD_NAMES.dashboard, layout_config: JSON.stringify(CANVAS), background: JSON.stringify(BACKGROUND), sort_order: 0, created_by: USER, created_at: AT, updated_at: AT }];

/* Layout of a "7-day Delay report": header band, filters, KPI cards, daily bars per cold room, reasons / status donuts,
   Top 5 tables, cold rooms ranked, then every record. The date filter opens on the last 7 days (config.defaultPeriod '7d'). */
const TEAL = '#0F5257';
const ORANGE = '#E8762C';
const BLUE = '#2F6FD6';
const live = { columnId: col('การบันทึก'), mode: 'exclude', values: [COLD_DELETED] };
const KG = { columnId: col('น้ำหนัก (kg)'), aggregation: 'sum', label: 'กก.' };
const N = { columnId: null, aggregation: 'count', label: 'รายการ' };
const ds = (x: string | null, extra: Record<string, unknown> = {}) => ({ sheetId: SHEET, xColumnId: x, xBucket: 'none', series: [KG], limit: 50, filters: [live], ...extra });

const ROOM_COLORS = [BLUE, ORANGE, '#0F766E', '#E5484D', '#8B5CF6', '#F2B134', '#EC4899', '#64748B'];
const colorByName = Object.fromEntries(COLD_ROOMS.map((r, i) => [r, ROOM_COLORS[i]]));
const DONUT = [ORANGE, BLUE, '#14B8A6', '#8B5CF6', '#F2B134', '#E5484D', '#94A3B8', TEAL];

/* look: solid white cards (not quite #fff, so they do not turn into the theme's frosted glass), hairline border, soft shadow,
   a muted line under every title saying what is counted; one teal / orange / blue accent set; light grid lines. */
const GRID = '#EEF1F6';
const card = { showTitle: true, titleSize: 15, bg: 'rgba(255,255,255,0.97)', text: '#1B2333', border: '#E3E8EF', borderWidth: 1, radius: 16, shadow: 'sm', padding: 18 };
const sub = (subtitle: string, extra: Record<string, unknown> = {}) => ({ ...card, subtitle, ...extra });
let z = 0;
const widget = (key: string, type: string, title: string, box: [number, number, number, number], config: Record<string, unknown>, dataSource: Record<string, unknown> | null, style: Record<string, unknown> = card) => ({
  widget_id: id(`widget:${key}`), dashboard_id: DASH, widget_type: type, title, pos_x: box[0], pos_y: box[1], width: box[2], height: box[3], z_index: ++z, is_locked: false,
  config: JSON.stringify(config), style_config: JSON.stringify(style), data_source: dataSource ? JSON.stringify(dataSource) : null, created_at: AT, updated_at: AT,
});
const slicer = (key: string, column: string, x: number, w: number, config: Record<string, unknown>) =>
  widget(key, 'slicer', '', [x, 104, w, 88], { showLabel: true, labelSize: 12, radius: 10, targets: [], ...config }, ds(col(column), { filters: [] }), { ...card, showTitle: false, padding: 14 });
/** tapping a KPI card lists its rows (client DrillDialog) */
const DRILL_COLS = ['วันที่', 'ห้องเย็น', 'RM', 'Code', 'Line', 'สาเหตุ', 'น้ำหนัก (kg)', 'DCS (ชม.)', 'มาตรฐาน (ชม.)', 'เกินมาตรฐาน (ชม.)', 'สถานะ'];
const drill = (sortBy: string, description: string) => ({ columnIds: DRILL_COLS.map(col), sortColumnId: col(sortBy), sortDir: 'desc', highlightColumnId: col(sortBy), description });
const DRILLS: Record<string, ReturnType<typeof drill>> = {
  'kpi-kg': drill('น้ำหนัก (kg)', 'รายการในช่วงที่กรอง เรียงน้ำหนักมาก→น้อย'),
  'kpi-count': drill('วันที่', 'รายการในช่วงที่กรอง ล่าสุดก่อน'),
  'kpi-over': drill('เกินมาตรฐาน (ชม.)', 'เวลาที่เกินมาตรฐานของแต่ละรายการ (DCS ลบมาตรฐาน, ไม่เกิน = 0) เรียงมาก→น้อย'),
};
const kpi = (key: string, title: string, x: number, color: string, series: Record<string, unknown>, extra: Record<string, unknown>, subtitle: string, w = 400) =>
  widget(key, 'kpi', title, [x, 208, w, 136], { decimals: 0, color, prefix: '', ...extra, drill: DRILLS[key] }, ds(null, { series: [series] }), sub(subtitle, { titleSize: 14 }));
const top5 = (key: string, column: string, title: string, subtitle: string, label: string, box: [number, number, number, number], accent: string, series = [KG, N], decimals = 0) =>
  widget(key, 'table', title, box, { decimals, categoryLabel: label, showTotal: false, colLines: false, rank: true, dataBars: true, accent },
    ds(col(column), { series, sort: 'value_desc', limit: 5, filters: [live, { columnId: col(column), op: 'not_empty' }] }), sub(subtitle));

const widgets = [
  widget('title', 'text', '', [24, 16, 1232, 72], { text: 'Delay Cold Storage  —  รายงานวัตถุดิบ Delay ในห้องเย็น', fontSize: 24, fontWeight: 700, align: 'left', color: '#FFFFFF', valign: 'middle' }, null,
    { showTitle: false, bg: 'linear-gradient(115deg, #0B3B40 0%, #0F5257 45%, #12807C 100%)', borderWidth: 0, shadow: 'md', padding: 24, radius: 18 }),
  slicer('date', 'วันที่', 24, 392, { mode: 'date', defaultPeriod: 'yesterday', label: 'ช่วงวันที่ (เปิดมาเป็นเมื่อวาน)' }),
  slicer('room', 'ห้องเย็น', 432, 264, { mode: 'dropdown_search', multi: true, label: 'ห้องเย็น', placeholder: 'ทุกห้อง' }),
  slicer('line', 'Line', 712, 248, { mode: 'dropdown_search', multi: true, label: 'Line', placeholder: 'ทุกไลน์' }),
  slicer('reason', 'สาเหตุ', 976, 280, { mode: 'dropdown_search', multi: true, label: 'สาเหตุ', placeholder: 'ทุกสาเหตุ' }),

  kpi('kpi-kg', 'น้ำหนัก Delay รวม', 24, TEAL, KG, { suffix: ' กก.' }, 'ทุกห้อง ช่วงที่เลือก'),
  kpi('kpi-count', 'จำนวนรายการ Delay', 440, BLUE, N, { suffix: ' รายการ' }, 'ครั้งที่ QC บันทึก'),
  kpi('kpi-over', 'เกินมาตรฐานเฉลี่ย', 856, ORANGE, { columnId: col('เกินมาตรฐาน (ชม.)'), aggregation: 'avg', label: 'ชม.' }, { decimals: 1, suffix: ' ชม.' }, 'DCS − มาตรฐาน'),

  widget('chart', 'area', 'จำนวน Delay ต่อวัน แยกตามห้องเย็น', [24, 360, 1232, 376],
    { legend: true, legendPos: 'top', grid: true, gridColor: GRID, labels: false, decimals: 0, yMin: 0, curve: 'monotone', areaGradient: true, areaOpacity: 0.16, lineWidth: 2.5, colorByName, yTitle: 'จำนวนคัน', lastDays: 7, lastDaysEnd: 1 },
    ds(col('วันที่'), { series: [{ columnId: null, aggregation: 'count', label: 'จำนวนคัน' }], xBucket: 'daydmy', groupByColumnId: col('ห้องเย็น'), groupValues: COLD_ROOMS, sort: 'x_asc' }), sub('จำนวนคันที่ QC บันทึก Delay ในแต่ละวัน · 7 วันย้อนหลังนับถึงวันสุดท้ายที่เลือกในช่วงวันที่ (เปิดมา = ถึงเมื่อวาน)')),

  /* the same numbers as the lines above, written out: a cold room (= a line of the chart) per row, a day per column, last row = Sum of the day */
  widget('chart-table', 'table', 'ตารางจำนวน Delay ต่อวัน แยกตามห้องเย็น', [24, 752, 1232, 400],
    { transpose: true, rowTotal: false, totalLabel: 'Sum', categoryLabel: 'ห้องเย็น', decimals: 0, lastDays: 7, lastDaysEnd: 1 },
    ds(col('วันที่'), { series: [{ columnId: null, aggregation: 'count', label: 'จำนวนคัน' }], xBucket: 'daydmy', groupByColumnId: col('ห้องเย็น'), groupValues: COLD_ROOMS, sort: 'x_asc' }),
    sub('ค่าของแต่ละเส้นในกราฟด้านบน แยกตามวัน (1 แถว = 1 เส้น / 1 ห้องเย็น) · แถว Sum = ผลรวมของแต่ละวัน')),

  widget('daily', 'bar', 'น้ำหนัก Delay รายวัน (กก.) แยกตามห้องเย็น', [24, 1168, 608, 376],
    { legend: true, legendPos: 'top', grid: true, gridColor: GRID, labels: false, decimals: 0, yMin: 0, stacked: true, barRadius: 4, barMaxSize: 44, colorByName },
    ds(col('วันที่'), { xBucket: 'monthday', groupByColumnId: col('ห้องเย็น'), groupValues: COLD_ROOMS, sort: 'x_asc' }), sub('น้ำหนักวัตถุดิบที่ Delay ต่อวัน ซ้อนตามห้อง')),
  widget('reasons', 'doughnut', 'สาเหตุ Delay (% น้ำหนัก)', [648, 1168, 296, 376],
    { legend: true, legendPos: 'bottom', labels: false, legendPercent: true, innerRadius: 64, centerTotal: true, decimals: 0, colors: DONUT },
    ds(col('สาเหตุ'), { sort: 'value_desc', limit: 8, filters: [live, { columnId: col('สาเหตุ'), op: 'not_empty' }] }), sub('สัดส่วนน้ำหนักตามสาเหตุ · กลาง = รวม กก.')),
  widget('status', 'doughnut', 'สถานะวัตถุดิบ (% น้ำหนัก)', [960, 1168, 296, 376],
    { legend: true, legendPos: 'bottom', labels: false, legendPercent: true, innerRadius: 64, centerTotal: true, decimals: 0, colors: [TEAL, ORANGE, BLUE, '#F2B134', '#8B5CF6', '#94A3B8'] },
    ds(col('สถานะ'), { sort: 'value_desc', limit: 8, filters: [live, { columnId: col('สถานะ'), op: 'not_empty' }] }), sub('สัดส่วนน้ำหนักตามสถานะในห้องเย็น')),

  top5('top-rm', 'RM', 'Top 5 วัตถุดิบ', 'น้ำหนัก Delay มากที่สุด', 'วัตถุดิบ', [24, 1560, 400, 288], TEAL),
  top5('top-code', 'Code', 'Top 5 Code', 'น้ำหนัก Delay มากที่สุด', 'Code', [440, 1560, 400, 288], BLUE),
  widget('rooms', 'bar', 'ห้องเย็นที่มี Delay มากที่สุด', [856, 1560, 400, 288],
    { legend: false, grid: false, labels: true, labelDecimals: 0, decimals: 0, horizontal: true, colorByCategory: true, barRadius: 6, barMaxSize: 22, colors: ROOM_COLORS },
    ds(col('ห้องเย็น'), { sort: 'value_desc', limit: 8, filters: [live, { columnId: col('ห้องเย็น'), op: 'not_empty' }] }), sub('น้ำหนักรวม (กก.) เรียงมาก→น้อย')),

  top5('top-line', 'Line', 'Top 5 Line', 'น้ำหนัก Delay มากที่สุด', 'Line', [24, 1864, 400, 288], ORANGE),
  top5('top-reason', 'สาเหตุ', 'Top 5 สาเหตุ', 'น้ำหนัก Delay มากที่สุด', 'สาเหตุ', [440, 1864, 400, 288], '#8B5CF6'),
  top5('top-over', 'RM', 'เกินมาตรฐานนานที่สุด', 'ชั่วโมงที่เกินมาตรฐานสูงสุดของวัตถุดิบ', 'วัตถุดิบ', [856, 1864, 400, 288], '#E5484D',
    [{ columnId: col('เกินมาตรฐาน (ชม.)'), aggregation: 'max', label: 'เกินสูงสุด' }, { columnId: col('DCS (ชม.)'), aggregation: 'max', label: 'DCS' }], 1),

  widget('list', 'records', 'ข้อมูลทั้งหมด', [24, 2168, 1232, 600], {
    cardStyle: 'table', titleColumnIds: [col('เวลาบันทึก')],
    fieldColumnIds: ['ห้องเย็น', 'RM', 'Code', 'Line', 'สาเหตุ', 'น้ำหนัก (kg)', 'DCS (ชม.)', 'เกินมาตรฐาน (ชม.)', 'มาตรฐาน (ชม.)', 'สถานะ'].map(col),
    searchColumnIds: [], searchAll: true, showRev: false, sortColumnId: col('เวลาบันทึก'), sortDir: 'desc', alertColumnId: col('เกินมาตรฐาน (ชม.)'),
    pageSize: 50, placeholder: 'ค้นหา RM / Code / Line / สาเหตุ …', fontSize: 13,
  }, ds(null), sub('ทุกรายการในช่วงที่เลือก ล่าสุดก่อน · แถวที่เกินมาตรฐานมีสีเตือน')),
];
if (Math.max(...widgets.map((w) => w.pos_y + w.height)) > CANVAS.height) throw new Error('a widget is below the canvas');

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

/* The first layout (one area chart + Top 5 counts) already went to servers through delay_cold_storage.sql, which does not run again:
   this seed puts the current widgets on that dashboard. It touches only the seeded dashboard of the seeded sheet. */
const UPDATE = 'zz_delay_cold_storage_v2_report.sql';
const update = `-- DocHUB seed: "${COLD_NAMES.dashboard}" dashboard as a 7-day Delay report — generated by server/scripts/buildColdDelaySeed.ts (do not edit by hand)
-- Replaces the widgets of the dashboard that delay_cold_storage.sql created (already run on existing servers) with the current layout:
-- KPI cards, daily kg per cold room, reasons / status donuts, Top 5 tables, cold rooms ranked, all records. The rows are not touched.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
IF NOT EXISTS (SELECT 1 FROM Dashboards WHERE dashboard_id = '${DASH}')
   OR NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = '${SHEET}' AND is_deleted = 0)
BEGIN SELECT N'skipped (no seeded dashboard)' AS result; RETURN; END;

UPDATE Dashboards SET layout_config = ${lit(JSON.stringify(CANVAS))}, background = ${lit(JSON.stringify(BACKGROUND))}, updated_at = SYSUTCDATETIME()
WHERE dashboard_id = '${DASH}';

DELETE FROM DashboardWidgets WHERE dashboard_id = '${DASH}';

${insert('DashboardWidgets', widgets)}

SELECT N'updated' AS result;
`;
fs.writeFileSync(path.join(SEEDS, UPDATE), update, 'utf8');
console.log(`✓ ${UPDATE}`);

/* zz_delay_cold_storage_v4_count_chart.sql (added the area chart under the kg bars) already shipped and is kept as it is.
   v5: the area chart goes above the kg bars / donuts. Puts every widget of the seeded dashboard at its place in this file;
   nothing else of the widgets is changed. */
const LAYOUT_SEED = 'zz_delay_cold_storage_v5_count_chart_on_top.sql';
const layoutSql = `-- DocHUB seed: dashboard "${COLD_NAMES.dashboard}" — chart "จำนวน Delay ต่อวัน แยกตามห้องเย็น" above the daily kg bars and the donuts
-- — generated by server/scripts/buildColdDelaySeed.ts (do not edit by hand). Only the places (pos_x / pos_y / size) of the seeded widgets
-- change, and the canvas height; their settings are kept. Skipped when the seeded dashboard is not there.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
IF NOT EXISTS (SELECT 1 FROM Dashboards WHERE dashboard_id = '${DASH}')
BEGIN SELECT N'skipped (no seeded dashboard)' AS result; RETURN; END;

UPDATE Dashboards SET layout_config = JSON_MODIFY(CASE WHEN ISJSON(layout_config) = 1 THEN layout_config ELSE N'{}' END, '$.height', ${CANVAS.height}), updated_at = SYSUTCDATETIME()
WHERE dashboard_id = '${DASH}';

${widgets.map((w) => `UPDATE DashboardWidgets SET pos_x = ${w.pos_x}, pos_y = ${w.pos_y}, width = ${w.width}, height = ${w.height}, updated_at = SYSUTCDATETIME() WHERE widget_id = '${w.widget_id}' AND dashboard_id = '${DASH}';`).join('\n')}

SELECT N'updated' AS result;
`;
fs.writeFileSync(path.join(SEEDS, LAYOUT_SEED), layoutSql, 'utf8');
console.log(`✓ ${LAYOUT_SEED}`);

/* v6: tapping a KPI card lists the rows behind it (config.drill); only that setting of the three KPI cards changes. */
const DRILL_SEED = 'zz_delay_cold_storage_v6_kpi_drill.sql';
const drillSql = `-- DocHUB seed: dashboard "${COLD_NAMES.dashboard}" — tapping the KPI cards (น้ำหนักรวม / จำนวนรายการ / เกินมาตรฐานเฉลี่ย) lists every record,
-- e.g. the hours over the standard of each one — generated by server/scripts/buildColdDelaySeed.ts (do not edit by hand).
-- Sets config.drill of those three widgets only. Idempotent.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;

${Object.entries(DRILLS).map(([key, d]) => `UPDATE w
SET config = JSON_MODIFY(CASE WHEN ISJSON(w.config) = 1 THEN w.config ELSE N'{}' END, '$.drill', JSON_QUERY(${lit(JSON.stringify(d))})),
    updated_at = SYSUTCDATETIME()
FROM DashboardWidgets w
WHERE w.widget_id = '${id(`widget:${key}`)}' AND w.dashboard_id = '${DASH}' AND w.widget_type = N'kpi';`).join('\n\n')}

SELECT N'updated' AS result;
`;
fs.writeFileSync(path.join(SEEDS, DRILL_SEED), drillSql, 'utf8');
console.log(`✓ ${DRILL_SEED}`);

/* v7: the look (cards, header band, subtitles, chart / table options). Puts config, style and title of every seeded widget and the
   dashboard background as they are in this file; places and data are not touched. */
const LOOK_SEED = 'zz_delay_cold_storage_v7_look.sql';
const lookSql = `-- DocHUB seed: dashboard "${COLD_NAMES.dashboard}" — new look: gradient header band, white cards with a line under each title, rank badges
-- and bars in the Top 5 tables, lighter grid lines — generated by server/scripts/buildColdDelaySeed.ts (do not edit by hand).
-- Sets title / config / style of the seeded widgets and the background; places and data sources are not changed. Idempotent.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
IF NOT EXISTS (SELECT 1 FROM Dashboards WHERE dashboard_id = '${DASH}')
BEGIN SELECT N'skipped (no seeded dashboard)' AS result; RETURN; END;

UPDATE Dashboards SET background = ${lit(JSON.stringify(BACKGROUND))}, updated_at = SYSUTCDATETIME() WHERE dashboard_id = '${DASH}';

${widgets.map((w) => `UPDATE DashboardWidgets SET title = ${lit(w.title)}, config = ${lit(w.config)}, style_config = ${lit(w.style_config)}, updated_at = SYSUTCDATETIME()
WHERE widget_id = '${w.widget_id}' AND dashboard_id = '${DASH}';`).join('\n')}

SELECT N'updated' AS result;
`;
fs.writeFileSync(path.join(SEEDS, LOOK_SEED), lookSql, 'utf8');
console.log(`✓ ${LOOK_SEED}`);

/* v8: the picture of the app on the Application page (database/seed/files is copied into the uploads folder at start-up).
 * An app that already has a picture (chosen by an admin) keeps it. */
const ICON_SEED = 'zz_delay_cold_storage_v8_icon.sql';
const ICON_URL = '/uploads/delay_cold_storage_icon.png';
const iconSql = `-- DocHUB seed: app icon of "${COLD_NAMES.dashboard}" — generated by server/scripts/buildColdDelaySeed.ts (do not edit by hand).
-- Only when the app has no picture yet; its other settings (type, roles, order …) are not touched.
SET NOCOUNT ON;
IF NOT EXISTS (SELECT 1 FROM Dashboards WHERE dashboard_id = '${DASH}')
BEGIN SELECT N'skipped (no seeded dashboard)' AS result; RETURN; END;

IF EXISTS (SELECT 1 FROM Apps WHERE app_key = N'dash:${DASH.toLowerCase()}')
    UPDATE Apps SET icon_url = N'${ICON_URL}', updated_at = SYSUTCDATETIME()
    WHERE app_key = N'dash:${DASH.toLowerCase()}' AND ISNULL(icon_url, N'') = N'';
ELSE
    INSERT INTO Apps (app_key, kind, ref_id, icon_url) VALUES (N'dash:${DASH.toLowerCase()}', N'dashboard', N'${DASH.toLowerCase()}', N'${ICON_URL}');

SELECT N'icon set' AS result;
`;
fs.writeFileSync(path.join(SEEDS, ICON_SEED), iconSql, 'utf8');
console.log(`✓ ${ICON_SEED}`);

/* v9: the date filter opens on yesterday; the three KPI cards share the row (the "วันที่ Delay สูงสุด" card is gone); the daily trend line keeps its own
   period (7 days up to yesterday, config.lastDays) and shows DD/MM/YYYY under a "จำนวนคัน" axis. Idempotent. */
const V9_SEED = 'zz_delay_cold_storage_v9_yesterday.sql';
const V9_KEYS = ['date', 'kpi-kg', 'kpi-count', 'kpi-over', 'chart'];
const v9Sql = `-- DocHUB seed: dashboard "${COLD_NAMES.dashboard}" — date filter opens on yesterday, KPI row of three cards, trend line = 7 days to yesterday with DD/MM/YYYY and a "จำนวนคัน" axis
-- — generated by server/scripts/buildColdDelaySeed.ts (do not edit by hand). Removes the card "วันที่ Delay สูงสุด" and sets title / config / style / data source / place
-- of the widgets above. Skipped when the seeded dashboard is not there. Idempotent.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
IF NOT EXISTS (SELECT 1 FROM Dashboards WHERE dashboard_id = '${DASH}')
BEGIN SELECT N'skipped (no seeded dashboard)' AS result; RETURN; END;

DELETE FROM DashboardWidgets WHERE widget_id = '${id('widget:kpi-peak')}' AND dashboard_id = '${DASH}';

${widgets.filter((w) => V9_KEYS.some((k) => w.widget_id === id(`widget:${k}`))).map((w) => `UPDATE DashboardWidgets SET title = ${lit(w.title)}, config = ${lit(w.config)}, style_config = ${lit(w.style_config)}, data_source = ${w.data_source ? lit(w.data_source) : 'NULL'},
  pos_x = ${w.pos_x}, pos_y = ${w.pos_y}, width = ${w.width}, height = ${w.height}, updated_at = SYSUTCDATETIME()
WHERE widget_id = '${w.widget_id}' AND dashboard_id = '${DASH}';`).join('\n')}

SELECT N'updated' AS result;
`;
fs.writeFileSync(path.join(SEEDS, V9_SEED), v9Sql, 'utf8');
console.log(`✓ ${V9_SEED}`);

/* v10: the trend line's 7 days end on the last day chosen in the date filter (dashContext.withSlicers), e.g. today when today is chosen —
   it used to stay on "up to yesterday" whatever was chosen. Only the subtitle of the line changes here. Idempotent. */
const V10_SEED = 'zz_delay_cold_storage_v10_trend_follows_date.sql';
const v10Chart = widgets.find((w) => w.widget_id === id('widget:chart'))!;
const v10Sql = `-- DocHUB seed: dashboard "${COLD_NAMES.dashboard}" — subtitle of the trend line: 7 days up to the last day chosen in the date filter
-- — generated by server/scripts/buildColdDelaySeed.ts (do not edit by hand). Skipped when the seeded dashboard is not there. Idempotent.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
IF NOT EXISTS (SELECT 1 FROM Dashboards WHERE dashboard_id = '${DASH}')
BEGIN SELECT N'skipped (no seeded dashboard)' AS result; RETURN; END;

UPDATE DashboardWidgets SET style_config = ${lit(v10Chart.style_config)}, updated_at = SYSUTCDATETIME()
WHERE widget_id = '${v10Chart.widget_id}' AND dashboard_id = '${DASH}';

SELECT N'updated' AS result;
`;
fs.writeFileSync(path.join(SEEDS, V10_SEED), v10Sql, 'utf8');
console.log(`✓ ${V10_SEED}`);

/* v11: the table under the trend line (one cold room per row, a day per column, last row = Sum of the day). Existing servers: moves the widgets below it
   down by TABLE_H and adds the table; running it again changes nothing. */
const V11_SEED = 'zz_delay_cold_storage_v11_day_table.sql';
const TABLE_KEY = id('widget:chart-table');
const tableW = widgets.find((w) => w.widget_id === TABLE_KEY)!;
const MOVED = widgets.filter((w) => w.pos_y >= 752 + 400 + 16 - 1 && w.widget_id !== TABLE_KEY);
const v11Sql = `-- DocHUB seed: dashboard "${COLD_NAMES.dashboard}" — table of the daily count per cold room under the trend line (1 row = 1 line of the chart, a column per day, last row = Sum of the day)
-- — generated by server/scripts/buildColdDelaySeed.ts (do not edit by hand). Skipped when the seeded dashboard is not there or the table is already added. Idempotent.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
IF NOT EXISTS (SELECT 1 FROM Dashboards WHERE dashboard_id = '${DASH}')
   OR EXISTS (SELECT 1 FROM DashboardWidgets WHERE widget_id = '${TABLE_KEY}')
BEGIN SELECT N'skipped' AS result; RETURN; END;

${MOVED.map((w) => `UPDATE DashboardWidgets SET pos_y = ${w.pos_y}, updated_at = SYSUTCDATETIME() WHERE widget_id = '${w.widget_id}' AND dashboard_id = '${DASH}';`).join('\n')}

UPDATE Dashboards SET layout_config = JSON_MODIFY(CASE WHEN ISJSON(layout_config) = 1 THEN layout_config ELSE N'{}' END, '$.height', ${CANVAS.height}), updated_at = SYSUTCDATETIME()
WHERE dashboard_id = '${DASH}';

${insert('DashboardWidgets', [tableW])}

SELECT N'updated' AS result;
`;
fs.writeFileSync(path.join(SEEDS, V11_SEED), v11Sql, 'utf8');
console.log(`✓ ${V11_SEED}`);
