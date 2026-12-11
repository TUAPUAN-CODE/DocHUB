# Defect Rate (LNW, OVF)

ตารางกรอกข้อมูล + หน้า Dashboard ของ Defect Rate Cup 2 / Cup 3 / Cup 9 (ทำตามไฟล์ Excel "Defect LNW OVF Cup2 Mars" ของ QC) — Dashboard เดียว สลับดูแต่ละ Cup ด้วยปุ่ม

## ไฟล์กรอกข้อมูล (หน้าไฟล์ทั้งหมด)
- โฟลเดอร์ **Defect Rate (LNW, OVF)** มี 3 ไฟล์แยกกัน: **Defect Rate (LNW, OVF) Cup2**, **… Cup3**, **… Cup9** — แต่ละไฟล์มีชีตกรอกข้อมูลของ Cup นั้น (ชีตชื่อ Cup2 / Cup3 / Cup9)
- ลงให้เองตอนเปิดระบบ (โครงสร้างอย่างเดียว ไม่มีข้อมูล): `defect_rate_cup2.sql` สร้างไฟล์ Cup2; `zz_defect_rate_cups_sheets.sql` เพิ่มชีต Cup3 / Cup9 (และเปลี่ยนชื่อโฟลเดอร์เป็น "Defect Rate (LNW, OVF)"); `zz_defect_rate_cups_split.sql` ย้ายชีต Cup3 / Cup9 (รหัสชีตเดิม ข้อมูลที่กรอกแล้วอยู่ครบ) ไปเป็นไฟล์ของตัวเอง และคัดลอกสิทธิ์ไฟล์จาก Cup2 ให้ — ถ้าผู้ใช้เปลี่ยนชื่อโฟลเดอร์/ไฟล์เองไปแล้ว จะไม่ถูกเขียนทับ
- ทั้งสามชีตมีคอลัมน์และสูตรเหมือนกัน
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
ทดสอบสูตรกับค่าจาก Excel: `server/src/modules/defectRate/defectRate.test.ts` (ทั้งสามชีต)

## วางหลายแถวจาก Excel
- ในไฟล์นี้ copy ช่วงเซลล์จาก Excel (ทั้งแถว หรือหลายแถวพร้อมกัน — จะ copy แถวหัวตารางมาด้วยก็ได้ ระบบข้ามให้) แล้วคลิกช่อง **Date ของแถว \*** ล่างสุด → Ctrl+V → สร้างแถวใหม่ให้ทุกแถวที่วาง (ครั้งละหลายพันแถวได้)
- ถ้าวางแล้วมีช่องไหนผิดรูปแบบ (เช่น วันที่/ตัวเลขอ่านไม่ออก) ระบบไม่เพิ่มแถวใดเลย และบอกแถวที่/ชื่อคอลัมน์ที่ผิด
- ช่องสูตร (Total Defect, PPM, %…) ที่ copy มาจาก Excel ถูกข้าม แล้วคำนวณใหม่ให้
- เปิดด้วยตั้งค่าชีต `pasteAddRows` (seed `zz_defect_rate_cup2_paste_rows.sql`) — ไฟล์อื่นในระบบยังวางทับแถวที่มีอยู่ได้อย่างเดียวเหมือนเดิม

## หน้า Dashboard
- แอป **Defect Rate (LNW, OVF)** ในหน้า Application → `/defect-rate` (สิทธิ์หน้า `defectRate` — Master/Admin, ปรับได้ที่จัดการสิทธิ์; `/defect-rate-cup2` ส่งต่อมาที่ `/defect-rate?cup=2`)
- ปุ่มสลับ **Cup2 / Cup3 / Cup9** (พารามิเตอร์ `?cup=`) · กราฟเส้น LNW / Over NW / Total Defect (%) + เส้นประ **Base Line 0.2%** ในทุก Cup · ตาราง Date, ฐาน, LNW, OVF, Total Defect, PPM, %LNW, %Over NW, %Defect rate (เกิน 0.2% เป็นสีแดง) + ปุ่มเปิดตารางกรอกข้อมูลของ Cup นั้น
- Cup2 / Cup9 = รวมทุกแถวของวันเดียวกันในชีต (ทุกลูกค้า/Code/กะ) แล้วคำนวณ %LNW / %Over NW / %Defect rate / PPM จากผลรวม
- **Cup3 = ฐานเครื่องชั่ง (Mars) + แถวที่กรอกในชีต Cup3** บวกรวมกันรายวัน; แถวที่กรอกนับ PD Quantity เป็นฐานทั้ง "จำนวนที่สุ่ม" และ "PD Quantity"; ถ้าไม่ได้ตั้งค่าฐานเครื่องชั่งหรืออ่านไม่สำเร็จ แสดงเฉพาะที่กรอกพร้อมข้อความแจ้ง (Cup3 เลือกได้ไม่เกิน 122 วัน, Cup2/Cup9 ไม่เกิน 366 วัน)
- API: `GET /api/defect-rate?cup=2|3|9&from=yyyy-MM-dd&to=yyyy-MM-dd` (`server/src/modules/defectRate`) หาชีตจากรหัสที่ seed ให้ หรือจากชื่อไฟล์ + ชื่อชีต; คอลัมน์หาจากชื่อ (Date, PD Quantity, LNW, OVF) — อย่าเปลี่ยนชื่อสี่คอลัมน์นี้
- ชื่อแอปที่แอดมินเคยตั้งทับไว้ในหน้า Application (ตาราง Apps) จะไม่เปลี่ยนตาม — ถ้ายังเห็นชื่อ Cup3 ให้แก้ชื่อในหน้าจัดการแอป
