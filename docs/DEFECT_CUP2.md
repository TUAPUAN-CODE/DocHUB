# Defect Rate (LNW, OVF) Cup2

ตารางกรอกข้อมูล + หน้า Dashboard ของ Defect Rate Cup 2 (ทำตามไฟล์ Excel "Defect LNW OVF Cup2 Mars" ของ QC)

## ไฟล์กรอกข้อมูล (หน้าไฟล์ทั้งหมด)
- โฟลเดอร์ **Defect Rate (LNW, OVF) Cup2** → ไฟล์ **Defect Rate (LNW, OVF) Cup2** → ชีต **Cup2** (ลงให้เองตอนเปิดระบบ: `database/seed/defect_rate_cup2.sql`, โครงสร้างอย่างเดียว ไม่มีข้อมูล)
- ชีตเดียวเก็บทุกเดือน (Excel แยกชีตตามเดือน) — กรอกทีละแถว หรือ copy จาก Excel มาวางได้ (วันที่ `01.09.2026` / `01/09/2026` ได้ทั้งคู่)
- คอลัมน์ที่กรอก: Date · ลูกค้า · Code SAP · Short Code · Line · Shift (DS/NS) · PD Quantity · LNW · OVF
- คอลัมน์ที่คำนวณอัตโนมัติ (กรอกเองไม่ได้): สูตรเดียวกับ Excel

| คอลัมน์ | สูตร Excel | สูตรในระบบ |
|---|---|---|
| Total Defect | `=SUM(H:I)` | `SUM(LNW, OVF)` |
| PPM | `=J/G*1000000` | `Total Defect / PD Quantity * 1000000` (ทศนิยม 1 ตำแหน่ง) |
| %LNW | `=H/G` | `COALESCE(LNW,0) / PD Quantity` (แสดงเป็น %) |
| %Over NW | `=I/G` | `COALESCE(OVF,0) / PD Quantity` |
| %Defect rate | `=J/G` | `Total Defect / PD Quantity` |

ช่อง % เก็บเป็นอัตราส่วนเหมือน Excel (0.01445) และแสดงเป็น % (1.445%) ด้วยการตั้งค่าคอลัมน์ `validation.percent` (เปิด/ปิดได้ในหน้าตั้งค่าคอลัมน์ชนิดทศนิยม; จำนวนทศนิยมที่แสดง = ทศนิยมของคอลัมน์ − 2) · ส่งออก Excel ก็เป็นรูปแบบ % · LNW/OVF ว่าง นับเป็น 0 เหมือน Excel · ถ้า PD Quantity ว่างหรือเป็น 0 ช่องอัตราจะว่าง (ไม่ขึ้น error)
ทดสอบสูตรกับค่าจาก Excel: `server/src/modules/defectCup2/defectCup2.test.ts`

## วางหลายแถวจาก Excel
- ในไฟล์นี้ copy ช่วงเซลล์จาก Excel (ทั้งแถว หรือหลายแถวพร้อมกัน — จะ copy แถวหัวตารางมาด้วยก็ได้ ระบบข้ามให้) แล้วคลิกช่อง **Date ของแถว \*** ล่างสุด → Ctrl+V → สร้างแถวใหม่ให้ทุกแถวที่วาง (ครั้งละหลายพันแถวได้)
- ถ้าวางแล้วมีช่องไหนผิดรูปแบบ (เช่น วันที่/ตัวเลขอ่านไม่ออก) ระบบไม่เพิ่มแถวใดเลย และบอกแถวที่/ชื่อคอลัมน์ที่ผิด
- ช่องสูตร (Total Defect, PPM, %…) ที่ copy มาจาก Excel ถูกข้าม แล้วคำนวณใหม่ให้
- เปิดด้วยตั้งค่าชีต `pasteAddRows` (seed `zz_defect_rate_cup2_paste_rows.sql`) — ไฟล์อื่นในระบบยังวางทับแถวที่มีอยู่ได้อย่างเดียวเหมือนเดิม

## หน้า Dashboard
- แอป **Defect Rate (LNW, OVF) Cup2** ในหน้า Application → `/defect-rate-cup2` (สิทธิ์หน้า `defectRateCup2` — Master/Admin เหมือนหน้า Cup3, ปรับได้ที่จัดการสิทธิ์)
- รวมทุกแถวของวันเดียวกันในไฟล์ (ทุกลูกค้า/Code/กะ) แล้วคำนวณ %LNW / %Over NW / %Defect rate / PPM จากผลรวม → กราฟเส้น + ตาราง (เหมือนหน้า Cup3) + ปุ่มเปิดไฟล์กรอกข้อมูล
- API: `GET /api/defect-rate-cup2?from=yyyy-MM-dd&to=yyyy-MM-dd` (`server/src/modules/defectCup2`) หาชีตจากรหัสที่ seed ให้ หรือจากชื่อไฟล์ + ชื่อชีต; คอลัมน์หาจากชื่อ (Date, PD Quantity, LNW, OVF) — อย่าเปลี่ยนชื่อสี่คอลัมน์นี้
