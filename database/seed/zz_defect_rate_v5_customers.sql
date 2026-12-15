-- DocHUB seed: Defect Rate (LNW, OVF) — one data-entry file per CUSTOMER (owner's request 2026-12-15, replaces the files per line).
--  The rows say their production line in the column Line (Cup1 … Cup11), so the dashboard shows either one customer (all its lines) or one line
--  (all customers).
--  1. new files in the folder "Defect Rate (LNW, OVF)": "Defect Rate (LNW, OVF) Soup Cup" / "… Appetizer" / "… Selection" / "… Greenies" / "… Nutro" /
--     "… Trio", each with one sheet named after the customer: the same columns, formulas and paste-rows setting as before (structure only, no data);
--     file access (users + tags) copied from the Cup2 file;
--  2. the files per line ("… Cup1" … "… Cup11") go to the trash (is_deleted = 1, restorable from ถังขยะ; rows are not touched) — the owner said
--     their data is not needed.
-- Idempotent; skipped until the Cup2 sheet exists.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @fid UNIQUEIDENTIFIER = (SELECT TOP 1 f.file_id FROM Files f JOIN Sheets s ON s.file_id = f.file_id AND s.is_deleted = 0
  WHERE s.sheet_id = '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202' OR (f.file_name IN (N'Defect Rate (LNW, OVF) Cup2', N'Defect Rate (LNW, OVF) Cup2 Sharejoy', N'Defect Rate (LNW, OVF)') AND s.sheet_name = N'Cup2')
  ORDER BY CASE WHEN s.sheet_id = '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202' THEN 0 ELSE 1 END);
IF @fid IS NULL BEGIN SELECT N'skipped (no user yet: file not there)' AS result; RETURN; END;
DECLARE @u UNIQUEIDENTIFIER = (SELECT created_by FROM Files WHERE file_id = @fid);

-- 1. Soup Cup
IF NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = 'aec49645-d138-55ab-b667-469f9b21b164') AND NOT EXISTS (SELECT 1 FROM Files WHERE file_id = '5848cc0a-5310-5085-9d80-45fb42f70a3d')
BEGIN
  INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
  SELECT '5848cc0a-5310-5085-9d80-45fb42f70a3d', N'Defect Rate (LNW, OVF) Soup Cup', folder_id,
         N'บันทึก Defect Rate (LNW, OVF) ของลูกค้า Soup Cup (Sharejoy, Spread, Warw) ทุกไลน์ — ช่อง Line บอกไลน์ผลิต (Cup1–Cup11) · กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง · Dashboard: Application → Defect Rate (LNW, OVF)',
         icon, color, status, created_by
  FROM Files WHERE file_id = @fid;
  INSERT INTO FileAccess (file_id, user_id, permission, granted_by, granted_at, expires_at)
    SELECT '5848cc0a-5310-5085-9d80-45fb42f70a3d', user_id, permission, granted_by, granted_at, expires_at FROM FileAccess WHERE file_id = @fid;
  IF OBJECT_ID(N'dbo.FileTagAccess', N'U') IS NOT NULL
    INSERT INTO FileTagAccess (file_id, tag_id, permission, granted_by, granted_at, expires_at)
      SELECT '5848cc0a-5310-5085-9d80-45fb42f70a3d', tag_id, permission, granted_by, granted_at, expires_at FROM FileTagAccess WHERE file_id = @fid;
  INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
  VALUES ('aec49645-d138-55ab-b667-469f9b21b164', '5848cc0a-5310-5085-9d80-45fb42f70a3d', N'Soup Cup', 0, N'#DC2626', N'{"pasteAddRows":true}', @u);
  INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES
    ('32fbdb88-28e7-5c9f-88c1-1ac4faba69fb', 'aec49645-d138-55ab-b667-469f9b21b164', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
    ('6b371c30-cb40-5104-b1f4-f753dd421d23', 'aec49645-d138-55ab-b667-469f9b21b164', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, N'ลูกค้าปลายทาง เช่น Mars-Sharejoy EU (ข้อความอิสระ)', @u),
    ('5314c081-3fae-504e-b907-c8269826f1aa', 'aec49645-d138-55ab-b667-469f9b21b164', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
    ('a3517670-ca88-5468-8003-29c1c0027692', 'aec49645-d138-55ab-b667-469f9b21b164', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
    ('552c36c6-892d-5f43-a28c-ad87c6152fd2', 'aec49645-d138-55ab-b667-469f9b21b164', N'Line', N'varchar', 4, 70, 0, NULL, NULL, N'ไลน์ผลิต 1–11 (พิมพ์ 2 หรือ Cup2 ก็ได้ — วางจาก Excel ได้)', @u),
    ('2513a7d6-ef47-59d7-b387-063ad24bcbd3', 'aec49645-d138-55ab-b667-469f9b21b164', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
    ('fdece188-286c-5ff8-9938-94afb0d4c3cb', 'aec49645-d138-55ab-b667-469f9b21b164', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
    ('f75f69e6-ab46-5fad-a6c7-a1c51d4c8c15', 'aec49645-d138-55ab-b667-469f9b21b164', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
    ('49e8a95c-d386-53c9-9525-98bcabd8b46b', 'aec49645-d138-55ab-b667-469f9b21b164', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
    ('83c6b7d0-c6f2-5bf7-9a11-c5e0d2edb95f', 'aec49645-d138-55ab-b667-469f9b21b164', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#f75f69e6-ab46-5fad-a6c7-a1c51d4c8c15], [#49e8a95c-d386-53c9-9525-98bcabd8b46b])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
    ('cb17ce91-5f6a-5988-9b78-8f4cca81cca0', 'aec49645-d138-55ab-b667-469f9b21b164', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#83c6b7d0-c6f2-5bf7-9a11-c5e0d2edb95f] / [#fdece188-286c-5ff8-9938-94afb0d4c3cb] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
    ('805dc273-46ca-5c35-b16f-24bbf1ca84c0', 'aec49645-d138-55ab-b667-469f9b21b164', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#f75f69e6-ab46-5fad-a6c7-a1c51d4c8c15], 0) / [#fdece188-286c-5ff8-9938-94afb0d4c3cb]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('47277c0a-3c63-58cb-844a-1b995f92a9e4', 'aec49645-d138-55ab-b667-469f9b21b164', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#49e8a95c-d386-53c9-9525-98bcabd8b46b], 0) / [#fdece188-286c-5ff8-9938-94afb0d4c3cb]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('b840ed95-dd21-5947-9b68-d3b01d35db61', 'aec49645-d138-55ab-b667-469f9b21b164', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#83c6b7d0-c6f2-5bf7-9a11-c5e0d2edb95f] / [#fdece188-286c-5ff8-9938-94afb0d4c3cb]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u)
END;

-- 1. Appetizer
IF NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = 'dc508286-1fdd-5e6b-a901-cbc042ba5a10') AND NOT EXISTS (SELECT 1 FROM Files WHERE file_id = '79065483-7015-5e11-a9aa-9426bdd7ecb0')
BEGIN
  INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
  SELECT '79065483-7015-5e11-a9aa-9426bdd7ecb0', N'Defect Rate (LNW, OVF) Appetizer', folder_id,
         N'บันทึก Defect Rate (LNW, OVF) ของลูกค้า Appetizer ทุกไลน์ — ช่อง Line บอกไลน์ผลิต (Cup1–Cup11) · กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง · Dashboard: Application → Defect Rate (LNW, OVF)',
         icon, color, status, created_by
  FROM Files WHERE file_id = @fid;
  INSERT INTO FileAccess (file_id, user_id, permission, granted_by, granted_at, expires_at)
    SELECT '79065483-7015-5e11-a9aa-9426bdd7ecb0', user_id, permission, granted_by, granted_at, expires_at FROM FileAccess WHERE file_id = @fid;
  IF OBJECT_ID(N'dbo.FileTagAccess', N'U') IS NOT NULL
    INSERT INTO FileTagAccess (file_id, tag_id, permission, granted_by, granted_at, expires_at)
      SELECT '79065483-7015-5e11-a9aa-9426bdd7ecb0', tag_id, permission, granted_by, granted_at, expires_at FROM FileTagAccess WHERE file_id = @fid;
  INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
  VALUES ('dc508286-1fdd-5e6b-a901-cbc042ba5a10', '79065483-7015-5e11-a9aa-9426bdd7ecb0', N'Appetizer', 0, N'#DC2626', N'{"pasteAddRows":true}', @u);
  INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES
    ('856ba9f8-6403-553e-9a91-adea218e8aa5', 'dc508286-1fdd-5e6b-a901-cbc042ba5a10', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
    ('71626697-6b4a-5068-9311-5dac19640ce4', 'dc508286-1fdd-5e6b-a901-cbc042ba5a10', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, N'ลูกค้าปลายทาง เช่น Mars-Sharejoy EU (ข้อความอิสระ)', @u),
    ('e8be1e06-3d47-575e-9c36-6457d6e10558', 'dc508286-1fdd-5e6b-a901-cbc042ba5a10', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
    ('19babcab-3658-5afd-9499-4e95af1666e9', 'dc508286-1fdd-5e6b-a901-cbc042ba5a10', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
    ('a519711b-14c5-5f7a-b83c-7f6a2d5d2076', 'dc508286-1fdd-5e6b-a901-cbc042ba5a10', N'Line', N'varchar', 4, 70, 0, NULL, NULL, N'ไลน์ผลิต 1–11 (พิมพ์ 2 หรือ Cup2 ก็ได้ — วางจาก Excel ได้)', @u),
    ('62fce4fd-b70b-55d3-be20-5f9023970b21', 'dc508286-1fdd-5e6b-a901-cbc042ba5a10', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
    ('87c0c3df-785a-5778-ab67-c414d6bd4d25', 'dc508286-1fdd-5e6b-a901-cbc042ba5a10', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
    ('1d4bd704-2106-5f3f-952c-2e5f32e50425', 'dc508286-1fdd-5e6b-a901-cbc042ba5a10', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
    ('ac914ee1-a9d5-5158-957c-6c674352ff92', 'dc508286-1fdd-5e6b-a901-cbc042ba5a10', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
    ('1ebea1d6-f95c-5310-b1b7-555b858a0fcb', 'dc508286-1fdd-5e6b-a901-cbc042ba5a10', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#1d4bd704-2106-5f3f-952c-2e5f32e50425], [#ac914ee1-a9d5-5158-957c-6c674352ff92])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
    ('3c10b906-0dce-54b8-8a1c-792a942a6fe1', 'dc508286-1fdd-5e6b-a901-cbc042ba5a10', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#1ebea1d6-f95c-5310-b1b7-555b858a0fcb] / [#87c0c3df-785a-5778-ab67-c414d6bd4d25] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
    ('9bb861fe-fd36-5ef0-8120-329e80d3040a', 'dc508286-1fdd-5e6b-a901-cbc042ba5a10', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#1d4bd704-2106-5f3f-952c-2e5f32e50425], 0) / [#87c0c3df-785a-5778-ab67-c414d6bd4d25]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('221432d6-9096-5d53-bb42-573b70a2f26a', 'dc508286-1fdd-5e6b-a901-cbc042ba5a10', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#ac914ee1-a9d5-5158-957c-6c674352ff92], 0) / [#87c0c3df-785a-5778-ab67-c414d6bd4d25]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('73dc166b-f83a-5e04-9eea-2325493498bd', 'dc508286-1fdd-5e6b-a901-cbc042ba5a10', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#1ebea1d6-f95c-5310-b1b7-555b858a0fcb] / [#87c0c3df-785a-5778-ab67-c414d6bd4d25]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u)
END;

-- 1. Selection
IF NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = '48382688-d427-5bff-b056-b7f2cc1b85c4') AND NOT EXISTS (SELECT 1 FROM Files WHERE file_id = 'aa3ea563-ec26-5d27-9a14-77f8cb7f0808')
BEGIN
  INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
  SELECT 'aa3ea563-ec26-5d27-9a14-77f8cb7f0808', N'Defect Rate (LNW, OVF) Selection', folder_id,
         N'บันทึก Defect Rate (LNW, OVF) ของลูกค้า Selection ทุกไลน์ — ช่อง Line บอกไลน์ผลิต (Cup1–Cup11) · กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง · Dashboard: Application → Defect Rate (LNW, OVF)',
         icon, color, status, created_by
  FROM Files WHERE file_id = @fid;
  INSERT INTO FileAccess (file_id, user_id, permission, granted_by, granted_at, expires_at)
    SELECT 'aa3ea563-ec26-5d27-9a14-77f8cb7f0808', user_id, permission, granted_by, granted_at, expires_at FROM FileAccess WHERE file_id = @fid;
  IF OBJECT_ID(N'dbo.FileTagAccess', N'U') IS NOT NULL
    INSERT INTO FileTagAccess (file_id, tag_id, permission, granted_by, granted_at, expires_at)
      SELECT 'aa3ea563-ec26-5d27-9a14-77f8cb7f0808', tag_id, permission, granted_by, granted_at, expires_at FROM FileTagAccess WHERE file_id = @fid;
  INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
  VALUES ('48382688-d427-5bff-b056-b7f2cc1b85c4', 'aa3ea563-ec26-5d27-9a14-77f8cb7f0808', N'Selection', 0, N'#DC2626', N'{"pasteAddRows":true}', @u);
  INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES
    ('5ce67883-942e-5a96-9de9-d0349f8263a1', '48382688-d427-5bff-b056-b7f2cc1b85c4', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
    ('0f8b5a57-72f5-50c7-bfa5-a1c9ee46de04', '48382688-d427-5bff-b056-b7f2cc1b85c4', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, N'ลูกค้าปลายทาง เช่น Mars-Sharejoy EU (ข้อความอิสระ)', @u),
    ('a1513f19-d807-5600-8a62-497daeefb51d', '48382688-d427-5bff-b056-b7f2cc1b85c4', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
    ('3afc264f-6e46-5a81-b018-2ff53f37a7a5', '48382688-d427-5bff-b056-b7f2cc1b85c4', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
    ('24a270cc-5d71-5dee-8c1b-6d537160c6d5', '48382688-d427-5bff-b056-b7f2cc1b85c4', N'Line', N'varchar', 4, 70, 0, NULL, NULL, N'ไลน์ผลิต 1–11 (พิมพ์ 2 หรือ Cup2 ก็ได้ — วางจาก Excel ได้)', @u),
    ('1c5b4ba7-6ae9-5413-98a1-64ee832af979', '48382688-d427-5bff-b056-b7f2cc1b85c4', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
    ('173d379a-223d-5b1d-9406-a5ce23cceaf7', '48382688-d427-5bff-b056-b7f2cc1b85c4', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
    ('afac97c2-a2ec-57dc-9b66-586082a7649b', '48382688-d427-5bff-b056-b7f2cc1b85c4', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
    ('75acde72-8993-5e57-8532-27d0a57038bb', '48382688-d427-5bff-b056-b7f2cc1b85c4', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
    ('60f498d9-71bf-5f13-b13f-cedfbac325e2', '48382688-d427-5bff-b056-b7f2cc1b85c4', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#afac97c2-a2ec-57dc-9b66-586082a7649b], [#75acde72-8993-5e57-8532-27d0a57038bb])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
    ('78df987c-4311-5eeb-87fa-974016cd0ead', '48382688-d427-5bff-b056-b7f2cc1b85c4', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#60f498d9-71bf-5f13-b13f-cedfbac325e2] / [#173d379a-223d-5b1d-9406-a5ce23cceaf7] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
    ('1df69fbf-ec39-56a0-80aa-a2338721e9e2', '48382688-d427-5bff-b056-b7f2cc1b85c4', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#afac97c2-a2ec-57dc-9b66-586082a7649b], 0) / [#173d379a-223d-5b1d-9406-a5ce23cceaf7]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('363eb3ed-08c0-5c0a-a031-23693966092e', '48382688-d427-5bff-b056-b7f2cc1b85c4', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#75acde72-8993-5e57-8532-27d0a57038bb], 0) / [#173d379a-223d-5b1d-9406-a5ce23cceaf7]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('404da8f4-69ba-5b3e-99f5-95283b13a7bb', '48382688-d427-5bff-b056-b7f2cc1b85c4', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#60f498d9-71bf-5f13-b13f-cedfbac325e2] / [#173d379a-223d-5b1d-9406-a5ce23cceaf7]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u)
END;

-- 1. Greenies
IF NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c') AND NOT EXISTS (SELECT 1 FROM Files WHERE file_id = '1c9f75df-ac71-50ab-942a-f3df661f023c')
BEGIN
  INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
  SELECT '1c9f75df-ac71-50ab-942a-f3df661f023c', N'Defect Rate (LNW, OVF) Greenies', folder_id,
         N'บันทึก Defect Rate (LNW, OVF) ของลูกค้า Greenies ทุกไลน์ — ช่อง Line บอกไลน์ผลิต (Cup1–Cup11) · กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง · Dashboard: Application → Defect Rate (LNW, OVF)',
         icon, color, status, created_by
  FROM Files WHERE file_id = @fid;
  INSERT INTO FileAccess (file_id, user_id, permission, granted_by, granted_at, expires_at)
    SELECT '1c9f75df-ac71-50ab-942a-f3df661f023c', user_id, permission, granted_by, granted_at, expires_at FROM FileAccess WHERE file_id = @fid;
  IF OBJECT_ID(N'dbo.FileTagAccess', N'U') IS NOT NULL
    INSERT INTO FileTagAccess (file_id, tag_id, permission, granted_by, granted_at, expires_at)
      SELECT '1c9f75df-ac71-50ab-942a-f3df661f023c', tag_id, permission, granted_by, granted_at, expires_at FROM FileTagAccess WHERE file_id = @fid;
  INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
  VALUES ('94be119b-dc8d-5bea-aa73-74c9e5aa8f8c', '1c9f75df-ac71-50ab-942a-f3df661f023c', N'Greenies', 0, N'#DC2626', N'{"pasteAddRows":true}', @u);
  INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES
    ('2bb1e3bf-48d7-5213-93ca-31482311ff36', '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
    ('8865648b-ea79-5c37-8f08-6e6770649d28', '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, N'ลูกค้าปลายทาง เช่น Mars-Sharejoy EU (ข้อความอิสระ)', @u),
    ('21761e44-f9d6-5122-85cd-12225837a95a', '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
    ('1e5c977d-b814-53d0-8347-efd7e6b5953e', '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
    ('36cbfc18-404d-508d-af81-9d7c87b61345', '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c', N'Line', N'varchar', 4, 70, 0, NULL, NULL, N'ไลน์ผลิต 1–11 (พิมพ์ 2 หรือ Cup2 ก็ได้ — วางจาก Excel ได้)', @u),
    ('11280af4-af71-5310-9464-f0bb52b1fa17', '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
    ('71fecb9d-13f3-5dd1-ba18-ee149bcbdf52', '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
    ('de63c014-9ebd-50d9-b94b-542e77bfc71d', '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
    ('907b4610-2631-54bd-aaec-df728030bd37', '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
    ('744d5e2c-0d57-50ce-aeff-776542ffced9', '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#de63c014-9ebd-50d9-b94b-542e77bfc71d], [#907b4610-2631-54bd-aaec-df728030bd37])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
    ('5422f3bd-c755-5bac-ba9a-ecaa2e1377ad', '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#744d5e2c-0d57-50ce-aeff-776542ffced9] / [#71fecb9d-13f3-5dd1-ba18-ee149bcbdf52] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
    ('88870cae-5452-5421-922c-f40e55f5b7d2', '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#de63c014-9ebd-50d9-b94b-542e77bfc71d], 0) / [#71fecb9d-13f3-5dd1-ba18-ee149bcbdf52]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('96fe0151-3da4-514c-ba7c-5cf5acc969b2', '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#907b4610-2631-54bd-aaec-df728030bd37], 0) / [#71fecb9d-13f3-5dd1-ba18-ee149bcbdf52]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('d8e80075-92c0-5b21-b876-19b69080a213', '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#744d5e2c-0d57-50ce-aeff-776542ffced9] / [#71fecb9d-13f3-5dd1-ba18-ee149bcbdf52]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u)
END;

-- 1. Nutro
IF NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = 'cb949355-cc73-5cd5-bffd-a7242a635894') AND NOT EXISTS (SELECT 1 FROM Files WHERE file_id = '1800ece3-c75d-5684-84a3-44bc01a117f0')
BEGIN
  INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
  SELECT '1800ece3-c75d-5684-84a3-44bc01a117f0', N'Defect Rate (LNW, OVF) Nutro', folder_id,
         N'บันทึก Defect Rate (LNW, OVF) ของลูกค้า Nutro ทุกไลน์ — ช่อง Line บอกไลน์ผลิต (Cup1–Cup11) · กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง · Dashboard: Application → Defect Rate (LNW, OVF)',
         icon, color, status, created_by
  FROM Files WHERE file_id = @fid;
  INSERT INTO FileAccess (file_id, user_id, permission, granted_by, granted_at, expires_at)
    SELECT '1800ece3-c75d-5684-84a3-44bc01a117f0', user_id, permission, granted_by, granted_at, expires_at FROM FileAccess WHERE file_id = @fid;
  IF OBJECT_ID(N'dbo.FileTagAccess', N'U') IS NOT NULL
    INSERT INTO FileTagAccess (file_id, tag_id, permission, granted_by, granted_at, expires_at)
      SELECT '1800ece3-c75d-5684-84a3-44bc01a117f0', tag_id, permission, granted_by, granted_at, expires_at FROM FileTagAccess WHERE file_id = @fid;
  INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
  VALUES ('cb949355-cc73-5cd5-bffd-a7242a635894', '1800ece3-c75d-5684-84a3-44bc01a117f0', N'Nutro', 0, N'#DC2626', N'{"pasteAddRows":true}', @u);
  INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES
    ('8f4d8bf7-6dd6-5636-817f-9a1c9a4ac769', 'cb949355-cc73-5cd5-bffd-a7242a635894', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
    ('eae16733-90bb-5fa7-bf9f-6989fa4f593e', 'cb949355-cc73-5cd5-bffd-a7242a635894', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, N'ลูกค้าปลายทาง เช่น Mars-Sharejoy EU (ข้อความอิสระ)', @u),
    ('ba59bd27-f454-55a3-81b5-a5d6c32a502b', 'cb949355-cc73-5cd5-bffd-a7242a635894', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
    ('eb13579f-345e-5838-b40f-bdbd549932fb', 'cb949355-cc73-5cd5-bffd-a7242a635894', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
    ('1d2f2520-f54e-5bbc-91cb-87aa0b669682', 'cb949355-cc73-5cd5-bffd-a7242a635894', N'Line', N'varchar', 4, 70, 0, NULL, NULL, N'ไลน์ผลิต 1–11 (พิมพ์ 2 หรือ Cup2 ก็ได้ — วางจาก Excel ได้)', @u),
    ('5bb3078d-b211-5daf-a145-90e8cee82a24', 'cb949355-cc73-5cd5-bffd-a7242a635894', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
    ('7bc0a021-2dba-5077-ac71-ffbd1214cb18', 'cb949355-cc73-5cd5-bffd-a7242a635894', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
    ('04b3e751-ae6c-5d3e-ac0c-d386c55d8e0d', 'cb949355-cc73-5cd5-bffd-a7242a635894', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
    ('24255008-f971-5280-b6b6-2f34dcb0a5bf', 'cb949355-cc73-5cd5-bffd-a7242a635894', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
    ('61ef7758-1c54-5991-bb1e-ccb2e5ccfc30', 'cb949355-cc73-5cd5-bffd-a7242a635894', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#04b3e751-ae6c-5d3e-ac0c-d386c55d8e0d], [#24255008-f971-5280-b6b6-2f34dcb0a5bf])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
    ('6deaaf8a-2aa3-56b6-93f3-c7bb8ae181a7', 'cb949355-cc73-5cd5-bffd-a7242a635894', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#61ef7758-1c54-5991-bb1e-ccb2e5ccfc30] / [#7bc0a021-2dba-5077-ac71-ffbd1214cb18] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
    ('5f945346-36cf-556f-9a28-7e6649f2476d', 'cb949355-cc73-5cd5-bffd-a7242a635894', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#04b3e751-ae6c-5d3e-ac0c-d386c55d8e0d], 0) / [#7bc0a021-2dba-5077-ac71-ffbd1214cb18]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('1716b742-6d61-5d1e-9b7f-573d1bc2f508', 'cb949355-cc73-5cd5-bffd-a7242a635894', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#24255008-f971-5280-b6b6-2f34dcb0a5bf], 0) / [#7bc0a021-2dba-5077-ac71-ffbd1214cb18]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('509fb20d-6640-512c-af30-13d5f25b6233', 'cb949355-cc73-5cd5-bffd-a7242a635894', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#61ef7758-1c54-5991-bb1e-ccb2e5ccfc30] / [#7bc0a021-2dba-5077-ac71-ffbd1214cb18]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u)
END;

-- 1. Trio
IF NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = '54b6efe5-d017-5c76-91c2-f6b9b0c96be9') AND NOT EXISTS (SELECT 1 FROM Files WHERE file_id = '796a7df7-d9fc-54b7-97ef-fd82b990631c')
BEGIN
  INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
  SELECT '796a7df7-d9fc-54b7-97ef-fd82b990631c', N'Defect Rate (LNW, OVF) Trio', folder_id,
         N'บันทึก Defect Rate (LNW, OVF) ของลูกค้า Trio ทุกไลน์ — ช่อง Line บอกไลน์ผลิต (Cup1–Cup11) · กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง · Dashboard: Application → Defect Rate (LNW, OVF)',
         icon, color, status, created_by
  FROM Files WHERE file_id = @fid;
  INSERT INTO FileAccess (file_id, user_id, permission, granted_by, granted_at, expires_at)
    SELECT '796a7df7-d9fc-54b7-97ef-fd82b990631c', user_id, permission, granted_by, granted_at, expires_at FROM FileAccess WHERE file_id = @fid;
  IF OBJECT_ID(N'dbo.FileTagAccess', N'U') IS NOT NULL
    INSERT INTO FileTagAccess (file_id, tag_id, permission, granted_by, granted_at, expires_at)
      SELECT '796a7df7-d9fc-54b7-97ef-fd82b990631c', tag_id, permission, granted_by, granted_at, expires_at FROM FileTagAccess WHERE file_id = @fid;
  INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
  VALUES ('54b6efe5-d017-5c76-91c2-f6b9b0c96be9', '796a7df7-d9fc-54b7-97ef-fd82b990631c', N'Trio', 0, N'#DC2626', N'{"pasteAddRows":true}', @u);
  INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES
    ('a494032a-7b48-51c5-a5f2-824c7fcc9361', '54b6efe5-d017-5c76-91c2-f6b9b0c96be9', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
    ('301fd593-0503-51a3-b048-1d8b0bf1e3da', '54b6efe5-d017-5c76-91c2-f6b9b0c96be9', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, N'ลูกค้าปลายทาง เช่น Mars-Sharejoy EU (ข้อความอิสระ)', @u),
    ('358b1ece-fa89-54dd-8e39-2a23bc1be2c9', '54b6efe5-d017-5c76-91c2-f6b9b0c96be9', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
    ('ae95536f-9030-5e4c-a4fb-707e9bdfca34', '54b6efe5-d017-5c76-91c2-f6b9b0c96be9', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
    ('55ff225d-0d5e-54d3-8b97-720de88e51f0', '54b6efe5-d017-5c76-91c2-f6b9b0c96be9', N'Line', N'varchar', 4, 70, 0, NULL, NULL, N'ไลน์ผลิต 1–11 (พิมพ์ 2 หรือ Cup2 ก็ได้ — วางจาก Excel ได้)', @u),
    ('a1f27bd6-ca4b-5f42-9a54-e779c616cfbb', '54b6efe5-d017-5c76-91c2-f6b9b0c96be9', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
    ('169f9ce8-4fb2-5889-a90c-21943f4de1c0', '54b6efe5-d017-5c76-91c2-f6b9b0c96be9', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
    ('13062394-c114-5a5d-83dc-fce8a20bd62e', '54b6efe5-d017-5c76-91c2-f6b9b0c96be9', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
    ('863b80e3-db37-5f23-bd73-64b2aece8fb1', '54b6efe5-d017-5c76-91c2-f6b9b0c96be9', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
    ('2a2b70eb-6641-5bbf-80ba-f87c980530bb', '54b6efe5-d017-5c76-91c2-f6b9b0c96be9', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#13062394-c114-5a5d-83dc-fce8a20bd62e], [#863b80e3-db37-5f23-bd73-64b2aece8fb1])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
    ('884d0f8d-64a3-58c9-8141-6a0f95a2a0ec', '54b6efe5-d017-5c76-91c2-f6b9b0c96be9', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#2a2b70eb-6641-5bbf-80ba-f87c980530bb] / [#169f9ce8-4fb2-5889-a90c-21943f4de1c0] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
    ('d55337c0-0687-5a67-b02c-49f8b435624b', '54b6efe5-d017-5c76-91c2-f6b9b0c96be9', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#13062394-c114-5a5d-83dc-fce8a20bd62e], 0) / [#169f9ce8-4fb2-5889-a90c-21943f4de1c0]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('ef60d74e-dacd-5f8b-bc72-afa700213a8a', '54b6efe5-d017-5c76-91c2-f6b9b0c96be9', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#863b80e3-db37-5f23-bd73-64b2aece8fb1], 0) / [#169f9ce8-4fb2-5889-a90c-21943f4de1c0]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('167d94b5-c28e-5bc2-8007-a580a7cbe6e2', '54b6efe5-d017-5c76-91c2-f6b9b0c96be9', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#2a2b70eb-6641-5bbf-80ba-f87c980530bb] / [#169f9ce8-4fb2-5889-a90c-21943f4de1c0]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u)
END;

-- 2. the files per line → trash (only once the customer files exist)
IF EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = 'aec49645-d138-55ab-b667-469f9b21b164')
  UPDATE f SET is_deleted = 1, deleted_at = SYSUTCDATETIME(), deleted_by = @u, updated_at = SYSUTCDATETIME()
  FROM Files f WHERE f.is_deleted = 0 AND f.file_id IN (SELECT file_id FROM Sheets WHERE sheet_id IN ('4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5', '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', 'b32b6c83-1304-52b3-9a6e-694772012717', 'ff3300e1-cf67-57ad-80e6-003012a3c770', '25883b2a-111e-543d-94c5-23e89a0ad943', 'adb98d39-4a45-5578-89ab-2ac148d485b9', '5cb2b368-6e19-54fe-854d-5c2b3a814636', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', 'e1f93e17-e9ee-58bb-a36c-138602a595d2', '1079f3ae-f096-585d-a324-69608873d2b7'));
SELECT N'done' AS result;
