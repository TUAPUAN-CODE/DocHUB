# Defect Rate (LNW, OVF)

ตารางกรอกข้อมูล + หน้า Dashboard ของ Defect Rate — Cup2 Sharejoy / Cup3 Sharejoy / Cup3 Appetizer / Cup9 Appetizer / Cup10 Nuto/Selection / Cup11 Nuto/Selection (ทำตามไฟล์ Excel "Defect LNW OVF Cup2 Mars" ของ QC) — Dashboard เดียว สลับดูแต่ละ Cup ด้วยปุ่ม

## ไฟล์กรอกข้อมูล (หน้าไฟล์ทั้งหมด)
- โฟลเดอร์ **Defect Rate (LNW, OVF)** มี 5 ไฟล์แยกกัน: **Defect Rate (LNW, OVF) Cup2 Sharejoy**, **… Cup3 Sharejoy**, **… Cup9 Appetizer**, **… Cup10 Nuto-Selection**, **… Cup11 Nuto-Selection** — แต่ละไฟล์มีชีตกรอกข้อมูลของ Cup นั้น (ชีตชื่อ Cup2 / Cup3 / Cup9 / Cup10 / Cup11) · ในชื่อไฟล์ใช้ `-` แทน `/` (Nuto-Selection) เพราะ `/` ใช้ในชื่อไฟล์ที่ดาวน์โหลดไม่ได้
- ลงให้เองตอนเปิดระบบ (โครงสร้างอย่างเดียว ไม่มีข้อมูล): `defect_rate_cup2.sql` สร้างไฟล์ Cup2; `zz_defect_rate_cups_sheets.sql` เพิ่มชีต Cup3 / Cup9 (และเปลี่ยนชื่อโฟลเดอร์เป็น "Defect Rate (LNW, OVF)"); `zz_defect_rate_cups_split.sql` ย้ายชีต Cup3 / Cup9 (รหัสชีตเดิม ข้อมูลที่กรอกแล้วอยู่ครบ) ไปเป็นไฟล์ของตัวเอง และคัดลอกสิทธิ์ไฟล์จาก Cup2 ให้; `zz_defect_rate_cups_v3_names.sql` (2026-12) เติมชื่อสินค้าท้ายชื่อไฟล์ Cup2 / Cup3 / Cup9 และสร้างไฟล์ Cup10 / Cup11 (โครงสร้างเดียวกัน สิทธิ์คัดลอกจากไฟล์ Cup2) — ถ้าผู้ใช้เปลี่ยนชื่อโฟลเดอร์/ไฟล์เองไปแล้ว จะไม่ถูกเขียนทับ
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
- ปุ่มสลับ **Cup2 Sharejoy / Cup3 Sharejoy / Cup3 Appetizer / Cup9 Appetizer / Cup10 Nuto/Selection / Cup11 Nuto/Selection** (พารามิเตอร์ `?cup=2 | 3wh | 3 | 9 | 10 | 11` — ค่าเดิม ลิงก์เก่าใช้ได้) · กราฟเส้น LNW / Over NW / Total Defect (%) + เส้นประ **Base Line 0.2%** ในทุกมุมมอง · ตาราง Date, ฐาน, LNW, OVF, Total Defect, PPM, %LNW, %Over NW, %Defect rate (เกิน 0.2% เป็นสีแดง) + ปุ่มเปิดตารางกรอกข้อมูล
- **Cup3 Appetizer** (`cup=3`, เดิมชื่อ "Cup3 ตรวจใน Line") = ดึงจากฐานเครื่องชั่ง (Mars) อย่างเดียว — **ไม่รวม** ตารางที่ QC กรอก (เลือก "จำนวนที่สุ่ม" หรือ "PD Quantity" เป็นฐานได้; ไม่เกิน 122 วันต่อครั้ง; ถ้ายังไม่ได้ตั้งค่าฐานเครื่องชั่งจะขึ้นข้อความแจ้ง)
- **Cup3 Sharejoy** (`cup=3wh`, เดิมชื่อ "Cup3 ตรวจ WH") = แถวที่กรอกในชีต Cup3 ของไฟล์ "Defect Rate (LNW, OVF) Cup3 Sharejoy" อย่างเดียว — ไม่ใช้ฐานเครื่องชั่ง
- Cup2 Sharejoy / Cup9 Appetizer / Cup10 / Cup11 Nuto/Selection = รวมทุกแถวของวันเดียวกันในชีต (ทุกลูกค้า/Code/กะ) แล้วคำนวณ %LNW / %Over NW / %Defect rate / PPM จากผลรวม (ไม่เกิน 366 วันต่อครั้ง)
- API: `GET /api/defect-rate?cup=2|3|3wh|9|10|11&from=yyyy-MM-dd&to=yyyy-MM-dd` (`server/src/modules/defectRate`) หาชีตจากรหัสที่ seed ให้ หรือจากชื่อไฟล์ (ชื่อใหม่หรือชื่อเดิม) + ชื่อชีต; คอลัมน์หาจากชื่อ (Date, PD Quantity, LNW, OVF) — อย่าเปลี่ยนชื่อสี่คอลัมน์นี้
- ชื่อแอปที่แอดมินเคยตั้งทับไว้ในหน้า Application (ตาราง Apps) จะไม่เปลี่ยนตาม — ถ้ายังเห็นคำอธิบายแบบเก่า (Cup3 ตรวจใน Line / ตรวจ WH) ให้แก้ในหน้าจัดการแอป
