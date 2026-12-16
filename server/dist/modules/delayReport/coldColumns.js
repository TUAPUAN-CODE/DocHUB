"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.COLD_COLS = exports.COLD_DELETED = exports.COLD_ROOMS = exports.COLD_CONNECTOR_NAME = exports.COLD_NAMES = void 0;
/**
 * DelayHUB's "QC Check" of materials in the cold rooms → DocHUB file "Delay Cold Storage" (sheet "QC Check", dashboard of the same name).
 * `field` = the name in DelayHUB's GET /api/export/cold-qc · the file itself is a structure-only seed built from this list
 * (scripts/buildColdDelaySeed.ts); its rows come from the connector (coldDelay.ts).
 */
exports.COLD_NAMES = { folder: 'Delay HUB', file: 'Delay Cold Storage', sheet: 'QC Check', dashboard: 'Delay Cold Storage' };
exports.COLD_CONNECTOR_NAME = 'DelayHUB → Delay Cold Storage';
/** one line per cold room on the chart, in this order (same colour every time), also a room with nothing to count */
exports.COLD_ROOMS = ['CSR 3', 'Chill 2', 'Chill 4', 'Chill 5', 'Chill 6', '4C', 'Ante', 'LargeRoom'];
/** value of "การบันทึก" for a record deleted in DelayHUB (the dashboard leaves those out) */
exports.COLD_DELETED = 'ลบแล้ว';
exports.COLD_COLS = [
    { name: 'qc_check_id', field: 'qc_check_id', dataType: 'int', width: 100, description: 'รหัสรายการ QC Check ใน DelayHUB (คีย์ของการดึงข้อมูล)' },
    { name: 'วันที่', field: 'check_date', dataType: 'date', width: 110, description: 'วันที่กด QC Check' },
    { name: 'เวลาบันทึก', field: 'checked_at', dataType: 'datetime', width: 150 },
    { name: 'ห้องเย็น', field: 'room', dataType: 'varchar', width: 100, description: 'ห้องที่รถเข็นจอดตอนกด QC Check' },
    { name: 'RM', field: 'mat_name', dataType: 'varchar', width: 240 },
    { name: 'Code', field: 'code', dataType: 'varchar', width: 140 },
    { name: 'Line', field: 'line', dataType: 'varchar', width: 90 },
    { name: 'สาเหตุ', field: 'reason', dataType: 'varchar', width: 220 },
    { name: 'DCS (ชม.)', field: 'dcs_h', dataType: 'float', width: 100, description: 'ชั่วโมงที่อยู่ในห้องเย็นรวมทุกรอบ (ยังไม่ออก = นับถึงตอนดึงข้อมูล)' },
    { name: 'มาตรฐาน (ชม.)', field: 'std_h', dataType: 'float', width: 110 },
    { name: 'เกินมาตรฐาน (ชม.)', field: 'over_h', dataType: 'float', width: 130, description: 'DCS ลบมาตรฐาน (ไม่เกิน = 0)' },
    { name: 'สถานะ', field: 'cold_status', dataType: 'varchar', width: 140 },
    { name: 'การบันทึก', field: 'record_status', dataType: 'varchar', width: 100, description: 'ปกติ / ลบแล้ว (ลบใน DelayHUB — แดชบอร์ดไม่นับ)' },
    { name: 'รหัส RM', field: 'mat', dataType: 'varchar', width: 130 },
    { name: 'Batch', field: 'batch', dataType: 'varchar', width: 160 },
    { name: 'น้ำหนัก (kg)', field: 'weight', dataType: 'float', width: 110 },
    { name: 'รถเข็น', field: 'tro_id', dataType: 'varchar', width: 80 },
    { name: 'ผู้บันทึก', field: 'recorded_by', dataType: 'varchar', width: 110 },
    { name: 'mapping_id', field: 'mapping_id', dataType: 'int', width: 100 },
];
//# sourceMappingURL=coldColumns.js.map