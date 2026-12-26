"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CONFIG_ROLES = exports.PAGES = void 0;
const ALL = ['viewer', 'user', 'master', 'admin'];
const BUILDERS = ['master', 'admin'];
exports.PAGES = [
    { key: 'home', label: 'หน้าแรก', kind: 'page', defaults: ALL, hint: 'ปิดแล้ว ผู้ใช้เข้าระบบจะไปหน้าแรกของเมนูที่เห็นแทน' },
    { key: 'news', label: 'ข่าวสาร', kind: 'page', defaults: ALL },
    { key: 'browse', label: 'ไฟล์ทั้งหมด', kind: 'page', defaults: ALL, hint: 'ปิดแล้วยังเปิดไฟล์จากลิงก์ที่แชร์ / รายการโปรดได้' },
    { key: 'requests', label: 'คำขออนุมัติ', kind: 'page', defaults: ALL, hint: 'อนุมัติเอกสาร · คำขอสิทธิ์ไฟล์ · คำขอสร้างบัญชี (Admin) · คำขอ Tag (ขอ Tag ได้ทุกคน · Master ขึ้นไปอนุมัติและจัดการ Tag)' },
    { key: 'audit', label: 'ประวัติการแก้ไข', kind: 'page', defaults: BUILDERS, hint: 'User / Viewer เห็นเฉพาะการแก้ไขของตัวเอง' },
    { key: 'users', label: 'จัดการผู้ใช้', kind: 'page', defaults: ['admin'], floor: 'admin' },
    { key: 'monitor', label: 'Monitor', kind: 'page', defaults: ['admin'] },
    { key: 'trash', label: 'ถังขยะ', kind: 'page', defaults: ALL },
    { key: 'devices', label: 'อุปกรณ์ (RFID/IoT)', kind: 'page', defaults: BUILDERS, floor: 'master' },
    { key: 'connectors', label: 'ดึงข้อมูลจากลิงก์/API', kind: 'page', defaults: BUILDERS, floor: 'master' },
    { key: 'apps', label: 'Application', kind: 'page', defaults: ALL, always: true, hint: 'ไอคอนแอป: แดชบอร์ดทุกอัน · แผนผลิต · แอปที่ Admin เพิ่ม — ทุก role เห็นเสมอ' },
    { key: 'inkcodePlan', label: 'นำเข้าแผนผลิต (InkCode)', kind: 'page', defaults: BUILDERS, floor: 'master', notInNav: true, hint: 'เปิดจากแอป แผนผลิต ในหน้า Application' },
    { key: 'rftCheck', label: 'ตรวจข้อมูล RFT', kind: 'page', defaults: BUILDERS, floor: 'master', notInNav: true, hint: 'เปิดจากแอป ตรวจข้อมูล RFT ในหน้า Application — บอกว่าไฟล์/ชีต/คอลัมน์/ไลน์ไหนมีปัญหา' },
    { key: 'rftReport', label: 'RFT Report ITC-SK', kind: 'page', defaults: BUILDERS, floor: 'master', notInNav: true, hint: 'หน้ารายงาน %RFT (Can/Cup/Pouch/Spout/Sachet, PF1-2, WH, ITC-SK, รายวัน) และโหมด Present' },
    { key: 'netweightQc', label: 'Netweight QC', kind: 'page', defaults: BUILDERS, floor: 'master', notInNav: true, hint: 'ค่า Netweight ที่ QC ชั่ง พร้อม Line / ลูกค้า / Code ผลิต (อ่านจากฐานเครื่องชั่ง, อ่านอย่างเดียว)' },
    { key: 'xwebMonitor', label: 'XWEB Monitor', kind: 'page', defaults: BUILDERS, notInNav: true, hint: 'ค่าสดและ Alarm จาก XWEB EVO (อ่านอย่างเดียว ไม่บันทึกค่า)' },
    { key: 'coldRoom', label: 'อุณหภูมิห้องเย็น (F3QCRM02)', kind: 'page', defaults: ALL, notInNav: true, hint: 'เปิดจากแอป: กราฟอุณหภูมิแต่ละห้อง ช่วงที่เกิน Target (Defrost / เกินจริง) และส่งออก PDF — ตั้งค่าห้องได้เฉพาะ Admin' },
    { key: 'defectRate', label: 'Defect Rate (LNW, OVF)', kind: 'page', defaults: BUILDERS, floor: 'master', notInNav: true, hint: 'กราฟเส้น + ตาราง LNW / Over NW / Total Defect ดูแยกตามลูกค้า (Soup Cup / Appetizer / Selection / Greenies / Nutro / Trio) หรือตามไลน์ผลิต Cup1–Cup11 พร้อมเส้น Base Line 0.2% — จากตารางที่ QC กรอก (ไฟล์รายเดือนแยกโฟลเดอร์ปี มีคอลัมน์ Customer)' },
    { key: 'mdBeltAnalysis', label: 'MD Analysis — สายพาน (F3QCPF06)', kind: 'page', defaults: ALL, notInNav: true, hint: 'เปิดจากแอป: กราฟ Pareto / วงกลม / แนวโน้ม / Histogram + ตารางรายละเอียด จากทุกใบตรวจ DAILY METAL DETECTOR SENSITIVITY TEST REPORT (อ่านอย่างเดียว)' },
    { key: 'mdPipeAnalysis', label: 'MD Analysis — In pipe (F3QCPFB7)', kind: 'page', defaults: ALL, notInNav: true, hint: 'เปิดจากแอป: กราฟ Pareto / วงกลม / แนวโน้ม / Histogram + ตารางรายละเอียด จากทุกใบตรวจ DAILY METAL IN PIPE DETECTOR SENSITIVITY TEST REPORT (อ่านอย่างเดียว)' },
    { key: 'search', label: 'Search', kind: 'page', defaults: ALL },
    { key: 'dashboards', label: 'แดชบอร์ด', kind: 'page', defaults: ALL, notInNav: true, hint: 'แดชบอร์ดแต่ละอันเป็นแอปในหน้า Application' },
    { key: 'guide', label: 'คู่มือ', kind: 'page', defaults: ALL },
    { key: 'settings', label: 'ตั้งค่า', kind: 'page', defaults: ALL, always: true },
    { key: 'permissions', label: 'จัดการสิทธิ์', kind: 'page', defaults: ['admin'], floor: 'admin', lockedFor: ['admin'] },
    { key: 'ai', label: 'ผู้ช่วย AI (ไอคอน AI บนแถบด้านบน)', kind: 'feature', defaults: ['admin'] },
];
/** Roles whose pages a root sets (root itself always sees everything) */
exports.CONFIG_ROLES = ['viewer', 'user', 'master', 'admin'];
//# sourceMappingURL=registry.js.map