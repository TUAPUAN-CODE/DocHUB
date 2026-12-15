# Defect Rate (LNW, OVF)

ตารางกรอกข้อมูล + หน้า Dashboard ของ Defect Rate แยกตามลูกค้า (Soup Cup / Appetizer / Selection / Greenies / Nutro / Trio) และไลน์ผลิต Cup1–Cup11 (ทำตามไฟล์ Excel "Defect LNW OVF Cup2 Mars" ของ QC)

## ไฟล์กรอกข้อมูล (หน้าไฟล์ทั้งหมด)
- โฟลเดอร์ **Defect Rate (LNW, OVF)** มี 1 ไฟล์ต่อไลน์ผลิต: **Defect Rate (LNW, OVF) Cup1** … **Cup11** — แต่ละไฟล์มีชีตกรอกข้อมูลของไลน์นั้น (ชีตชื่อ Cup1 … Cup11)
- ลงให้เองตอนเปิดระบบ (โครงสร้างอย่างเดียว ไม่มีข้อมูล): `defect_rate_cup2.sql` สร้างไฟล์ Cup2; `zz_defect_rate_cups_sheets.sql` เพิ่มชีต Cup3 / Cup9 (และเปลี่ยนชื่อโฟลเดอร์เป็น "Defect Rate (LNW, OVF)"); `zz_defect_rate_cups_split.sql` ย้ายชีต Cup3 / Cup9 (รหัสชีตเดิม ข้อมูลที่กรอกแล้วอยู่ครบ) ไปเป็นไฟล์ของตัวเอง และคัดลอกสิทธิ์ไฟล์จาก Cup2 ให้; `zz_defect_rate_cups_v3_names.sql` (2026-12) เติมชื่อสินค้าท้ายชื่อไฟล์ Cup2 / Cup3 / Cup9 และสร้างไฟล์ Cup10 / Cup11 (โครงสร้างเดียวกัน สิทธิ์คัดลอกจากไฟล์ Cup2); `zz_defect_rate_lines_v4.sql` (2026-12-15) เปลี่ยนชื่อไฟล์กลับเป็น "… CupN" (ชื่อไลน์อย่างเดียว) และสร้างไฟล์ Cup1, Cup4–Cup8 — ถ้าผู้ใช้เปลี่ยนชื่อโฟลเดอร์/ไฟล์เองไปแล้ว จะไม่ถูกเขียนทับ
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
- แอป **Defect Rate (LNW, OVF)** ในหน้า Application → `/defect-rate` (สิทธิ์หน้า `defectRate` — Master/Admin, ปรับได้ที่จัดการสิทธิ์; `/defect-rate-cup2` ส่งต่อมาที่ `/defect-rate?cup=2`)
- ปุ่ม **ลูกค้า** Soup Cup (Sharejoy, Spread, Warw) / Appetizer / Selection / Greenies / Nutro / Trio + dropdown **ไลน์ผลิต** Cup1–Cup11 (พารามิเตอร์ `?customer=soup|appetizer|selection|greenies|nutro|trio&line=1…11`) · กราฟเส้น LNW / Over NW / Total Defect (%) + เส้นประ **Base Line 0.2%** · ตาราง Date, ฐาน, LNW, OVF, Total Defect, PPM, %LNW, %Over NW, %Defect rate (เกิน 0.2% เป็นสีแดง) + ปุ่มเปิดตารางกรอกข้อมูลของไลน์
- ลูกค้าไหนมีไลน์ไหน = `LINES_OF` ใน `server/src/modules/defectRate/service.ts` (ตอนนี้ทุกลูกค้าเลือกได้ทุกไลน์ — รอเจ้าของระบบบอกว่าไลน์ไหนของลูกค้าไหน) — แก้ที่นั่นที่เดียว หน้าเว็บอ่านจาก `GET /api/defect-rate/options`
- ข้อมูลของลูกค้า + ไลน์ = แถวในชีตของไลน์นั้นที่ช่อง **ลูกค้า** เป็นลูกค้านั้น รวมรายวัน (ทุก Code/กะ) แล้วคำนวณ %LNW / %Over NW / %Defect rate / PPM จากผลรวม (ไม่เกิน 366 วันต่อครั้ง)
  - ช่องลูกค้าเป็นข้อความอิสระ ระบบอ่านชื่อจากคำในช่อง (`customerOfText`, รวมคำสะกดผิดในไฟล์ QC): Sharejoy / Share joy / Sharejyo / Spread / Warm / Marm / Soup → Soup Cup · Appetizer / Appetzer → Appetizer · Selection · Greenies · Nutro (Nuto) · Trio
  - แถวที่เขียนแค่ประเทศ (Mars EU, Mars-Australia, Mars KOREA …) นับเป็น **ลูกค้าหลักของไลน์** (`MAIN_OF`: Cup2 = Soup Cup, Cup3 = Soup Cup, Cup9 = Appetizer — ไลน์อื่นรอกำหนด); ไลน์ที่ยังไม่มีลูกค้าหลัก แถวพวกนี้ไม่นับให้ใคร และหน้ากราฟแจ้งจำนวนแถว
- ยกเว้น **Appetizer + Cup3** (`SCALE_DB`, เดิม "Cup3 ตรวจใน Line") = ดึงจากฐานเครื่องชั่ง (Mars) อย่างเดียว — **ไม่รวม** ตาราง Cup3 ที่ QC กรอก (เลือก "จำนวนที่สุ่ม" หรือ "PD Quantity" เป็นฐานได้; ไม่เกิน 366 วันต่อครั้ง — อ่านจากฐานทีละช่วง 61 วัน ครั้งละ 2 ช่วง แล้วรวม (`defectByDayLong`), PD ของใบสั่งผลิตนับครั้งเดียวในวันแรกที่ชั่งในช่วงที่เลือก; ช่วงที่จบก่อนเมื่อวานเก็บผลไว้ในหน่วยความจำ 6 ชม. เปิดซ้ำจึงเร็ว)
- ลิงก์เก่า `?cup=2 | 3wh | 3 | 9 | 10 | 11` ยังเปิดได้ (`OLD_CUP`: 3 → Appetizer Cup3, 3wh → Soup Cup Cup3)
- API: `GET /api/defect-rate?customer=…&line=…&from=yyyy-MM-dd&to=yyyy-MM-dd` (`server/src/modules/defectRate`) หาชีตจากรหัสที่ seed ให้ หรือจากชื่อไฟล์ (ชื่อปัจจุบันหรือชื่อเดิม) + ชื่อชีต; คอลัมน์หาจากชื่อ (Date, PD Quantity, LNW, OVF) — อย่าเปลี่ยนชื่อสี่คอลัมน์นี้
- ชื่อแอปที่แอดมินเคยตั้งทับไว้ในหน้า Application (ตาราง Apps) จะไม่เปลี่ยนตาม — ถ้ายังเห็นคำอธิบายแบบเก่าให้แก้ในหน้าจัดการแอป
