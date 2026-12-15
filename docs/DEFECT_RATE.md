# Defect Rate (LNW, OVF)

ตารางกรอกข้อมูล + หน้า Dashboard ของ Defect Rate — กรอก 1 ไฟล์ต่อลูกค้า (Soup Cup / Appetizer / Selection / Greenies / Nutro / Trio) แต่ละแถวบอกไลน์ผลิตในช่อง Line (Cup1–Cup11); Dashboard ดูแยกตามลูกค้า หรือตามไลน์ (ทำตามไฟล์ Excel "Defect LNW OVF Cup2 Mars" ของ QC)

## ไฟล์กรอกข้อมูล (หน้าไฟล์ทั้งหมด)
- โฟลเดอร์ **Defect Rate (LNW, OVF)** มี 1 ไฟล์ต่อลูกค้า ชื่อไฟล์ = ชื่อลูกค้า: **Soup Cup** (Sharejoy, Spread, Warw), **Appetizer**, **Selection**, **Greenies**, **Nutro**, **Trio** (`zz_defect_rate_v6_short_names.sql`; เดิม "Defect Rate (LNW, OVF) <ลูกค้า>") — ชีตชื่อเดียวกับลูกค้า · ช่อง **Line** = ไลน์ผลิต (พิมพ์ `2`, `Cup2`, `Cup 2` ได้ — วางจาก Excel ที่เป็นเลข 2 ได้เลย) · ช่อง ลูกค้า = ลูกค้าปลายทาง (ข้อความอิสระ ไม่ใช้คำนวณ)
- ลงให้เองตอนเปิดระบบ (โครงสร้างอย่างเดียว ไม่มีข้อมูล): `defect_rate_cup2.sql` สร้างไฟล์ Cup2; `zz_defect_rate_cups_sheets.sql` เพิ่มชีต Cup3 / Cup9 (และเปลี่ยนชื่อโฟลเดอร์เป็น "Defect Rate (LNW, OVF)"); `zz_defect_rate_cups_split.sql` ย้ายชีต Cup3 / Cup9 (รหัสชีตเดิม ข้อมูลที่กรอกแล้วอยู่ครบ) ไปเป็นไฟล์ของตัวเอง และคัดลอกสิทธิ์ไฟล์จาก Cup2 ให้; `zz_defect_rate_cups_v3_names.sql` (2026-12) เติมชื่อสินค้าท้ายชื่อไฟล์ Cup2 / Cup3 / Cup9 และสร้างไฟล์ Cup10 / Cup11 (โครงสร้างเดียวกัน สิทธิ์คัดลอกจากไฟล์ Cup2); `zz_defect_rate_lines_v4.sql` (2026-12-15) เปลี่ยนชื่อไฟล์กลับเป็น "… CupN" (ชื่อไลน์อย่างเดียว) และสร้างไฟล์ Cup1, Cup4–Cup8; `zz_defect_rate_v5_customers.sql` (2026-12-15) สร้างไฟล์ตามลูกค้า 6 ไฟล์ (สิทธิ์คัดลอกจากไฟล์ Cup2) และย้ายไฟล์ตามไลน์ Cup1–Cup11 ลงถังขยะ (กู้คืนได้ — เจ้าของบอกว่าไม่ใช้ข้อมูลเก่า) — ถ้าผู้ใช้เปลี่ยนชื่อโฟลเดอร์/ไฟล์เองไปแล้ว จะไม่ถูกเขียนทับ
- ทุกชีตมีคอลัมน์และสูตรเหมือนกัน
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
ทดสอบสูตรกับค่าจาก Excel: `server/src/modules/defectRate/defectRate.test.ts` (ทุกชีต)

## วางหลายแถวจาก Excel
- ในไฟล์นี้ copy ช่วงเซลล์จาก Excel (ทั้งแถว หรือหลายแถวพร้อมกัน — จะ copy แถวหัวตารางมาด้วยก็ได้ ระบบข้ามให้) แล้วคลิกช่อง **Date ของแถว \*** ล่างสุด → Ctrl+V → สร้างแถวใหม่ให้ทุกแถวที่วาง (ครั้งละหลายพันแถวได้)
- ถ้าวางแล้วมีช่องไหนผิดรูปแบบ (เช่น วันที่/ตัวเลขอ่านไม่ออก) ระบบไม่เพิ่มแถวใดเลย และบอกแถวที่/ชื่อคอลัมน์ที่ผิด
- ช่องสูตร (Total Defect, PPM, %…) ที่ copy มาจาก Excel ถูกข้าม แล้วคำนวณใหม่ให้
- เปิดด้วยตั้งค่าชีต `pasteAddRows` (seed `zz_defect_rate_cup2_paste_rows.sql`) — ไฟล์อื่นในระบบยังวางทับแถวที่มีอยู่ได้อย่างเดียวเหมือนเดิม

## หน้า Dashboard
- แอป **Defect Rate (LNW, OVF)** ในหน้า Application → `/defect-rate` (สิทธิ์หน้า `defectRate` — Master/Admin, ปรับได้ที่จัดการสิทธิ์)
- ดูได้ 2 แบบ แยกกัน: เลือก **ลูกค้า** → ไลน์เป็น `-` = ทุกแถวในไฟล์ลูกค้านั้น (ทุกไลน์) · เลือก **ไลน์ผลิต** → ลูกค้าเป็น `-` = แถวที่ช่อง Line เป็นไลน์นั้น จากไฟล์ของทุกลูกค้า (พารามิเตอร์ `?customer=soup|appetizer|selection|greenies|nutro|trio` หรือ `?line=1…11`; ลิงก์เก่า `?cup=…` เปิดมุมมองไลน์)
- รวมแถวของวันเดียวกัน (ทุก Code/กะ) แล้วคำนวณ %LNW / %Over NW / %Defect rate / PPM จากผลรวม (ฐาน = PD Quantity, ไม่เกิน 366 วันต่อครั้ง) · กราฟเส้น LNW / Over NW / Total Defect (%) + เส้นประ **Base Line 0.2%** · ตาราง Date, PD Quantity, LNW, OVF, Total Defect, PPM, %LNW, %Over NW, %Defect rate (เกิน 0.2% เป็นสีแดง) + ปุ่มเปิดไฟล์ของลูกค้าที่เลือก
- แถวที่ช่อง Line ว่างหรืออ่านไม่ได้ (`lineOf`) ไม่นับในมุมมองไลน์ (หน้ากราฟแจ้งจำนวน) แต่ยังนับในมุมมองลูกค้า
- ไม่ใช้ฐานเครื่องชั่งในหน้านี้แล้ว (เจ้าของเลือก 2026-12-15) — ฟังก์ชันอ่านฐานแบบหลายช่วง `defectByDayLong` ยังอยู่ใน `server/src/modules/netweight/service.ts`
- API: `GET /api/defect-rate?customer=…&line=…&from=yyyy-MM-dd&to=yyyy-MM-dd` (ต้องมี customer หรือ line อย่างน้อยหนึ่ง) · `GET /api/defect-rate/options` · หาชีตจากรหัสที่ seed ให้ หรือจากชื่อไฟล์ + ชื่อชีต; คอลัมน์หาจากชื่อ (Date, Line, PD Quantity, LNW, OVF) — อย่าเปลี่ยนชื่อห้าคอลัมน์นี้
- ชื่อแอปที่แอดมินเคยตั้งทับไว้ในหน้า Application (ตาราง Apps) จะไม่เปลี่ยนตาม — ถ้ายังเห็นคำอธิบายแบบเก่าให้แก้ในหน้าจัดการแอป
