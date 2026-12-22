import { q, q1, T } from '../../config/db';
import { loadColumns, writeCell } from '../../services/cellWriter';
import { registerAfterCellsWritten } from '../../services/hooks';
import type { ExtraWrite } from '../../services/hooks';
import { toColumnDef } from '../../shared/cellValue';

/**
 * A column with `validation.fillFrom` is filled from a settings sheet when another column of the row is picked:
 * RFT daily production → pick the Line, and Packaging + Plant come from the sheet "Line / PKG". The user can change the value afterwards:
 * it is only set again when the Line itself changes (or when it is still empty), so a hand-made change stays.
 * Runs inside the user's transaction like the formula columns do (and before them: a formula may read the filled value).
 */
const clean = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());

/** the value of `resultColumn` in the settings row whose `keyColumn` equals the picked text */
export async function masterValue(sheetId: string, keyColumnId: string, resultColumnId: string, key: string, tx?: any): Promise<string | null> {
  const r = await q1(
    `SELECT TOP 1 rc.value_text AS v FROM Cells kc
       JOIN Rows r ON r.row_id = kc.row_id AND r.is_deleted = 0 AND r.sheet_id = @s
       JOIN Cells rc ON rc.row_id = kc.row_id AND rc.column_id = @res
      WHERE kc.column_id = @key AND kc.value_text = @v ORDER BY r.row_order`,
    { s: T.uuid(sheetId), key: T.uuid(keyColumnId), res: T.uuid(resultColumnId), v: T.text(key) }, tx);
  const v = clean(r?.v);
  return v || null;
}

registerAfterCellsWritten(async (ctx) => {
  const cols = (await loadColumns(ctx.sheetId, ctx.tx)).map((c) => ({ raw: c, def: toColumnDef(c) }));
  const fills = cols.filter((c) => c.def.validation?.fillFrom?.localColumnId);
  if (!fills.length || !ctx.rowIds.length) return [];
  const extra: ExtraWrite[] = [];
  for (const target of fills) {
    const f = target.def.validation.fillFrom!;
    const lineKey = String(f.localColumnId).toLowerCase();
    if (!cols.some((c) => String(c.def.column_id).toLowerCase() === lineKey)) continue;
    for (const rowId of ctx.rowIds) {
      const picked = clean((await q1(`SELECT value_text AS v FROM Cells WHERE row_id = @r AND column_id = @c`, { r: T.uuid(rowId), c: T.uuid(lineKey) }, ctx.tx))?.v);
      if (!picked) continue;
      const current = clean((await q1(`SELECT value_text AS v FROM Cells WHERE row_id = @r AND column_id = @c`, { r: T.uuid(rowId), c: T.uuid(target.def.column_id) }, ctx.tx))?.v);
      const lineChanged = !!ctx.changed?.some((x) => x.rowId.toLowerCase() === rowId.toLowerCase() && x.columnId.toLowerCase() === lineKey);
      if (current && !lineChanged) continue;                                   // somebody typed it (or it was filled before): leave it
      const value = await masterValue(f.sheetId, f.keyColumnId, f.resultColumnId, picked, ctx.tx);
      if (!value || value === current) continue;
      const w = await writeCell(ctx.tx, { sheetId: ctx.sheetId, rowId, col: target.def, value, userId: ctx.user.id, source: 'fill' });
      if (!w.changed) continue;
      const ro = await q(`SELECT row_order FROM Rows WHERE row_id = @r`, { r: T.uuid(rowId) }, ctx.tx);
      extra.push({ rowId, columnId: target.def.column_id, rowNo: Number(ro[0]?.row_order ?? 0), columnName: target.def.column_name, oldValue: w.oldValue, newValue: w.newValue, historyId: w.historyId, at: w.at });
    }
  }
  return extra;
});

export default {};
