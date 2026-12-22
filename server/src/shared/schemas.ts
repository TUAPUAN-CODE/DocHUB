import { z } from 'zod';
import { DATA_TYPES, normalizeValue, ColumnDef, SelectOption } from './cellValue';
import { badRequest, zColor, zId } from './http';

export const optionSchema = z.object({
  value: z.string().trim().min(1).max(200),
  label: z.string().trim().min(1).max(200),
  color: z.string().max(20).nullish(),
});

export const validationSchema = z
  .object({
    min: z.number().nullish(),
    max: z.number().nullish(),
    decimals: z.number().int().min(0).max(10).nullish(),
    /** number column holding a ratio that the grid shows as a percentage (0.01445 → 1.445%) */
    percent: z.boolean().nullish(),
    maxLength: z.number().int().min(1).max(20000).nullish(),
    maxDigits: z.number().int().min(1).max(30).nullish(),
    pattern: z.string().max(500).nullish(),
    patternMessage: z.string().max(200).nullish(),
    minDate: z.string().max(30).nullish(),
    maxDate: z.string().max(30).nullish(),
    maxSelections: z.number().int().min(1).max(500).nullish(),
    notMoreThan: z.string().trim().max(200).nullish(),
    allowEmpty: z.boolean().nullish(),
    /** filled by the server whenever the row changes: today's date (date columns) / the editor's name (text columns) */
    autoStamp: z.enum(['updatedAt', 'updatedBy']).nullish(),
    /** a new row's form starts with today's date / the time now (HH.mm) / the shift of the time now (D/S · N/S options) — the user may change it */
    autoFill: z.enum(['today', 'now', 'shift']).nullish(),
    /** select columns of one group get a "set all" bar in the row form (each column can still be changed on its own); the text is the bar's label */
    /** a text column typed with the browser's time picker (stored as HH.mm, e.g. 19.50) */
    inputAs: z.enum(['time']).nullish(),
    formGroup: z.string().trim().max(60).nullish(),
    fillFrom: z.object({ localColumnId: zId, sheetId: zId, keyColumnId: zId, resultColumnId: zId }).nullish(),
    formula: z.object({ expr: z.string().trim().min(1).max(2000), sources: z.array(z.object({ alias: z.string().trim().min(1).max(40), sheetId: z.string().max(60) })).max(10).optional() }).nullish(),
    alert: z
      .object({
        startColumnId: zId,
        endColumnId: zId.nullish(),
        limitColumnId: zId,
        normalColor: z.string().max(9).nullish(),
        notify: z.object({ targetId: z.string().trim().min(5).max(64), levelIdx: z.array(z.number().int().min(0).max(7)).max(8).nullish(), labelColumnIds: z.array(zId).max(4).nullish() }).nullish(),
        levels: z.array(z.object({ atPct: z.number().min(0).max(100000), color: z.string().max(9), label: z.string().max(40).nullish() })).min(1).max(8),
      })
      .nullish(),
    docNumber: z
      .object({
        template: z.string().trim().min(1).max(100),
        prefixes: z.array(z.string().trim().min(1).max(50)).max(200).nullish(),
        prefixLookup: z.object({ sheetId: zId, columnId: zId }).nullish(),
        dateColumnId: zId.nullish(),
      })
      .nullish(),
    lookup: z
      .object({
        sheetId: z.union([zId, z.literal('')]).optional(),
        columnId: z.union([zId, z.literal('')]).optional(),
        parent: z.object({ localColumnId: zId, foreignColumnId: zId }).nullish(),
        users: z.object({ tag: z.string().trim().max(100).nullish() }).nullish(),
      })
      .refine((l) => !!l.users || (!!l.sheetId && !!l.columnId), 'เลือกตารางและคอลัมน์ต้นทางของตัวเลือก หรือเลือกดึงจากรายชื่อผู้ใช้')
      .nullish(),
  })
  .partial();

export const columnInput = z.object({
  name: z.string().trim().min(1, 'กรุณาตั้งชื่อคอลัมน์').max(200),
  dataType: z.enum(DATA_TYPES),
  isRequired: z.boolean().default(false),
  width: z.number().int().min(40).max(1200).default(160),
  defaultValue: z.any().optional(),
  placeholder: z.string().max(300).nullish(),
  description: z.string().max(500).nullish(),
  validation: validationSchema.nullish(),
  options: z.array(optionSchema).max(500).nullish(),
});
export type ColumnInput = z.infer<typeof columnInput>;

export const sheetInput = z.object({
  name: z.string().trim().min(1, 'กรุณาตั้งชื่อชีต').max(200),
  tabColor: zColor.nullish(),
  columns: z.array(columnInput).max(300).default([]),
});

export const filterSchema = z.object({
  columnId: z.string().max(60).transform((s) => s.toLowerCase()),
  mode: z.enum(['include', 'exclude']).optional(),
  values: z.array(z.union([z.string(), z.number(), z.boolean()])).max(5000).optional(),
  blank: z.boolean().optional(),
  op: z
    .enum([
      'contains',
      'not_contains',
      'starts_with',
      'ends_with',
      'eq',
      'neq',
      'gt',
      'gte',
      'lt',
      'lte',
      'between',
      'is_empty',
      'not_empty',
    ])
    .optional(),
  value: z.any().optional(),
  value2: z.any().optional(),
});

export const sortSchema = z.object({
  columnId: z.string().max(60).transform((s) => s.toLowerCase()),
  dir: z.enum(['asc', 'desc']),
});

/**
 * Validates a column definition beyond its shape: options for select types,
 * a compilable pattern, min <= max, and a default value that satisfies the column.
 * Returns the values to persist.
 */
export function checkColumnInput(input: ColumnInput) {
  const isSelect = input.dataType === 'select' || input.dataType === 'multi_select';
  const hasLookup = isSelect && !!input.validation?.lookup;
  if (input.dataType === 'doc_number' && !input.validation?.docNumber?.template) throw badRequest(`คอลัมน์ "${input.name}": กรุณากำหนดรูปแบบเลขที่`);
  let options: SelectOption[] = [];
  if (isSelect && !hasLookup) {
    options = (input.options ?? []).map((o) => ({ value: o.value, label: o.label, color: o.color ?? null }));
    if (!options.length) throw badRequest(`คอลัมน์ "${input.name}" ต้องมีตัวเลือกอย่างน้อย 1 รายการ`);
    const seen = new Set<string>();
    for (const o of options) {
      if (seen.has(o.value)) throw badRequest(`ตัวเลือก "${o.value}" ซ้ำในคอลัมน์ "${input.name}"`);
      seen.add(o.value);
    }
  }
  const validation = { ...(input.validation ?? {}) };
  if (validation.autoStamp) {
    const ok = validation.autoStamp === 'updatedAt' ? ['date', 'datetime'].includes(input.dataType) : ['varchar', 'text'].includes(input.dataType);
    if (!ok) throw badRequest(validation.autoStamp === 'updatedAt' ? `"${input.name}": เติมวันที่อัตโนมัติได้เฉพาะคอลัมน์วันที่` : `"${input.name}": เติมชื่อผู้แก้ไขอัตโนมัติได้เฉพาะคอลัมน์ข้อความ`);
  }
  if (validation.inputAs && input.dataType !== 'varchar') throw badRequest(`"${input.name}": ช่องเวลาใช้ได้กับคอลัมน์ข้อความสั้นเท่านั้น`);
  if (validation.autoFill) {
    const ok = validation.autoFill === 'shift' ? input.dataType === 'select' : validation.autoFill === 'today' ? input.dataType === 'date' : ['varchar', 'datetime'].includes(input.dataType);
    if (!ok) throw badRequest(`"${input.name}": เติมค่าเริ่มต้นอัตโนมัติ (${validation.autoFill}) ใช้กับชนิดคอลัมน์นี้ไม่ได้`);
  }
  if (validation.pattern) {
    try {
      new RegExp(validation.pattern);
    } catch {
      throw badRequest(`รูปแบบ (Regex) ของคอลัมน์ "${input.name}" ไม่ถูกต้อง`);
    }
  }
  if (validation.min != null && validation.max != null && validation.min > validation.max)
    throw badRequest(`ค่าต่ำสุดต้องไม่มากกว่าค่าสูงสุด ในคอลัมน์ "${input.name}"`);

  let defaultValue: unknown = null;
  if (!hasLookup && input.dataType !== 'doc_number' && !input.validation?.formula?.expr && input.defaultValue !== undefined && input.defaultValue !== null && input.defaultValue !== '') {
    const def: ColumnDef = {
      column_id: '',
      column_name: input.name,
      data_type: input.dataType,
      is_required: false,
      validation,
      options,
    };
    const n = normalizeValue(def, input.defaultValue);
    if (!n.ok) throw badRequest(`ค่าเริ่มต้นของ "${input.name}" ไม่ถูกต้อง: ${n.error}`);
    defaultValue = n.value;
  }
  return {
    validation: Object.keys(validation).length ? validation : null,
    options: isSelect ? options : null,
    defaultValue,
  };
}
