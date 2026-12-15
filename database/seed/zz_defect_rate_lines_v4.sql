-- DocHUB seed: Defect Rate (LNW, OVF) — one data-entry file per production line Cup1 … Cup11 (owner's request 2026-12-15).
--  The dashboard now picks a customer (Soup Cup / Appetizer / Selection / Greenies / Nutro / Trio) and then a line; the files are named after the line only:
--  1. the names the v3 seed gave ("… Cup2 Sharejoy", "… Cup3 Sharejoy", "… Cup9 Appetizer", "… Cup10 Nuto-Selection", "… Cup11 Nuto-Selection")
--     go back to "Defect Rate (LNW, OVF) CupN" (only while they still have that name — a name the users chose is left alone; rows are not touched);
--  2. new files Cup1, Cup4, Cup5, Cup6, Cup7, Cup8 in the same folder, each with one sheet CupN with the same columns, formulas and paste-rows
--     setting as the other cups (structure only, no data); file access (users + tags) copied from the Cup2 file.
-- Idempotent; skipped until the Cup2 sheet exists.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @fid UNIQUEIDENTIFIER = (SELECT TOP 1 f.file_id FROM Files f JOIN Sheets s ON s.file_id = f.file_id AND s.is_deleted = 0 WHERE f.is_deleted = 0
  AND (s.sheet_id = '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202' OR (f.file_name IN (N'Defect Rate (LNW, OVF) Cup2', N'Defect Rate (LNW, OVF) Cup2 Sharejoy', N'Defect Rate (LNW, OVF)') AND s.sheet_name = N'Cup2'))
  ORDER BY CASE WHEN s.sheet_id = '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202' THEN 0 ELSE 1 END);
IF @fid IS NULL BEGIN SELECT N'skipped (no user yet: file not there)' AS result; RETURN; END;
DECLARE @u UNIQUEIDENTIFIER = (SELECT created_by FROM Files WHERE file_id = @fid);

-- 1. file names = the line only
UPDATE f SET file_name = n.new_name, description = REPLACE(f.description, n.old_cup, n.new_cup), updated_at = SYSUTCDATETIME()
FROM Files f JOIN Sheets s ON s.file_id = f.file_id
JOIN (VALUES ('5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', N'Defect Rate (LNW, OVF) Cup2 Sharejoy', N'Defect Rate (LNW, OVF) Cup2', N'Cup 2 Sharejoy ', N'Cup 2 '),
             ('2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', N'Defect Rate (LNW, OVF) Cup3 Sharejoy', N'Defect Rate (LNW, OVF) Cup3', N'Cup 3 Sharejoy ', N'Cup 3 '),
             ('7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', N'Defect Rate (LNW, OVF) Cup9 Appetizer', N'Defect Rate (LNW, OVF) Cup9', N'Cup 9 Appetizer ', N'Cup 9 '),
             ('e1f93e17-e9ee-58bb-a36c-138602a595d2', N'Defect Rate (LNW, OVF) Cup10 Nuto-Selection', N'Defect Rate (LNW, OVF) Cup10', N'Cup 10 Nuto/Selection ', N'Cup 10 '),
             ('1079f3ae-f096-585d-a324-69608873d2b7', N'Defect Rate (LNW, OVF) Cup11 Nuto-Selection', N'Defect Rate (LNW, OVF) Cup11', N'Cup 11 Nuto/Selection ', N'Cup 11 ')) n (sheet_id, old_name, new_name, old_cup, new_cup)
  ON s.sheet_id = n.sheet_id AND f.file_name = n.old_name
WHERE f.is_deleted = 0;

-- 2. Cup1
IF NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5') AND NOT EXISTS (SELECT 1 FROM Files WHERE file_id = '008c0703-cd72-5d7a-a79a-c6ddf3b95792')
BEGIN
  INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
  SELECT '008c0703-cd72-5d7a-a79a-c6ddf3b95792', N'Defect Rate (LNW, OVF) Cup1', folder_id,
         N'บันทึก Defect Rate (LNW, OVF) ของ Cup 1 — กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง (สูตรเดียวกับไฟล์ Excel ของ QC) · Dashboard: Application → Defect Rate (LNW, OVF)',
         icon, color, status, created_by
  FROM Files WHERE file_id = @fid;
  INSERT INTO FileAccess (file_id, user_id, permission, granted_by, granted_at, expires_at)
    SELECT '008c0703-cd72-5d7a-a79a-c6ddf3b95792', user_id, permission, granted_by, granted_at, expires_at FROM FileAccess WHERE file_id = @fid;
  IF OBJECT_ID(N'dbo.FileTagAccess', N'U') IS NOT NULL
    INSERT INTO FileTagAccess (file_id, tag_id, permission, granted_by, granted_at, expires_at)
      SELECT '008c0703-cd72-5d7a-a79a-c6ddf3b95792', tag_id, permission, granted_by, granted_at, expires_at FROM FileTagAccess WHERE file_id = @fid;
  INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
  VALUES ('4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5', '008c0703-cd72-5d7a-a79a-c6ddf3b95792', N'Cup1', 0, N'#DC2626', N'{"pasteAddRows":true}', @u);
  INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES
    ('242ef821-c16a-5b9e-ab04-72647c6dd2b5', '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
    ('c6ca88a8-ffa7-506c-878d-b71e253658c0', '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, NULL, @u),
    ('95ba13b5-2798-521d-a2fc-668233bfc8bf', '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
    ('22514465-dbe5-543a-8e56-03ec87a66204', '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
    ('a7c62af5-658a-5d3f-b666-68dc42d8e2a8', '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5', N'Line', N'varchar', 4, 70, 0, NULL, NULL, NULL, @u),
    ('d94585df-bd62-58f9-8e85-87fcc613563c', '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
    ('229b7c6b-9b3a-553b-a70b-c6cb228c1828', '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
    ('9e704015-ab5e-5691-a826-ccc87f264d2c', '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
    ('23d9bf82-465f-5ba2-a0fa-4fd0ee69d4e3', '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
    ('1e1de684-117e-54da-9815-0e39263edb22', '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#9e704015-ab5e-5691-a826-ccc87f264d2c], [#23d9bf82-465f-5ba2-a0fa-4fd0ee69d4e3])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
    ('f86c1010-d65f-59b0-be1a-79b3d6729ce1', '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#1e1de684-117e-54da-9815-0e39263edb22] / [#229b7c6b-9b3a-553b-a70b-c6cb228c1828] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
    ('bfc95df7-4b45-550a-93f7-3ef9d42d6d17', '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#9e704015-ab5e-5691-a826-ccc87f264d2c], 0) / [#229b7c6b-9b3a-553b-a70b-c6cb228c1828]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('bba7d3b3-75b6-5524-9c2a-ca42031ffce2', '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#23d9bf82-465f-5ba2-a0fa-4fd0ee69d4e3], 0) / [#229b7c6b-9b3a-553b-a70b-c6cb228c1828]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('b4735634-6d2d-5cc6-bd36-72c52055d640', '4d70fe6b-ebc5-586a-8fc8-9eb719ad55e5', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#1e1de684-117e-54da-9815-0e39263edb22] / [#229b7c6b-9b3a-553b-a70b-c6cb228c1828]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u)
END;

-- 2. Cup4
IF NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = 'b32b6c83-1304-52b3-9a6e-694772012717') AND NOT EXISTS (SELECT 1 FROM Files WHERE file_id = '840cf0cd-1fe8-5d3b-bbf5-1fb69149c42b')
BEGIN
  INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
  SELECT '840cf0cd-1fe8-5d3b-bbf5-1fb69149c42b', N'Defect Rate (LNW, OVF) Cup4', folder_id,
         N'บันทึก Defect Rate (LNW, OVF) ของ Cup 4 — กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง (สูตรเดียวกับไฟล์ Excel ของ QC) · Dashboard: Application → Defect Rate (LNW, OVF)',
         icon, color, status, created_by
  FROM Files WHERE file_id = @fid;
  INSERT INTO FileAccess (file_id, user_id, permission, granted_by, granted_at, expires_at)
    SELECT '840cf0cd-1fe8-5d3b-bbf5-1fb69149c42b', user_id, permission, granted_by, granted_at, expires_at FROM FileAccess WHERE file_id = @fid;
  IF OBJECT_ID(N'dbo.FileTagAccess', N'U') IS NOT NULL
    INSERT INTO FileTagAccess (file_id, tag_id, permission, granted_by, granted_at, expires_at)
      SELECT '840cf0cd-1fe8-5d3b-bbf5-1fb69149c42b', tag_id, permission, granted_by, granted_at, expires_at FROM FileTagAccess WHERE file_id = @fid;
  INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
  VALUES ('b32b6c83-1304-52b3-9a6e-694772012717', '840cf0cd-1fe8-5d3b-bbf5-1fb69149c42b', N'Cup4', 0, N'#DC2626', N'{"pasteAddRows":true}', @u);
  INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES
    ('a7845384-82da-5fac-b22f-25f5a2bdb047', 'b32b6c83-1304-52b3-9a6e-694772012717', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
    ('00c3639f-8e07-5b07-aa92-0a8c2ce9e739', 'b32b6c83-1304-52b3-9a6e-694772012717', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, NULL, @u),
    ('fe513d39-22e2-5818-b560-85fbb7bfc28b', 'b32b6c83-1304-52b3-9a6e-694772012717', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
    ('d5b17ee8-f4aa-5623-a0dd-91cbcee57e6e', 'b32b6c83-1304-52b3-9a6e-694772012717', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
    ('f3a3a009-10ff-5dd9-8818-826674fa93dc', 'b32b6c83-1304-52b3-9a6e-694772012717', N'Line', N'varchar', 4, 70, 0, NULL, NULL, NULL, @u),
    ('77bbdc9d-be8d-5e4b-b6c8-63f13dce65bb', 'b32b6c83-1304-52b3-9a6e-694772012717', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
    ('301ca4a0-582a-5f03-a3bc-a172bd1f493a', 'b32b6c83-1304-52b3-9a6e-694772012717', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
    ('96d4ad2b-3d5a-539c-8ddc-81b369de7dc4', 'b32b6c83-1304-52b3-9a6e-694772012717', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
    ('2764cac6-8d19-5b2f-ab4e-dc3a2f3bb67e', 'b32b6c83-1304-52b3-9a6e-694772012717', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
    ('94637846-95d3-5f99-8316-bce1b1da2d34', 'b32b6c83-1304-52b3-9a6e-694772012717', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#96d4ad2b-3d5a-539c-8ddc-81b369de7dc4], [#2764cac6-8d19-5b2f-ab4e-dc3a2f3bb67e])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
    ('1f578607-d233-5b9d-95e8-d5d57f7518e3', 'b32b6c83-1304-52b3-9a6e-694772012717', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#94637846-95d3-5f99-8316-bce1b1da2d34] / [#301ca4a0-582a-5f03-a3bc-a172bd1f493a] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
    ('492330c4-956c-5b87-b766-283bf436e907', 'b32b6c83-1304-52b3-9a6e-694772012717', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#96d4ad2b-3d5a-539c-8ddc-81b369de7dc4], 0) / [#301ca4a0-582a-5f03-a3bc-a172bd1f493a]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('1f267736-3bd6-58ff-8de9-4b0c8b6b2410', 'b32b6c83-1304-52b3-9a6e-694772012717', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#2764cac6-8d19-5b2f-ab4e-dc3a2f3bb67e], 0) / [#301ca4a0-582a-5f03-a3bc-a172bd1f493a]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('4e6d5623-ac21-57a7-9021-aedd7620125a', 'b32b6c83-1304-52b3-9a6e-694772012717', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#94637846-95d3-5f99-8316-bce1b1da2d34] / [#301ca4a0-582a-5f03-a3bc-a172bd1f493a]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u)
END;

-- 2. Cup5
IF NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = 'ff3300e1-cf67-57ad-80e6-003012a3c770') AND NOT EXISTS (SELECT 1 FROM Files WHERE file_id = 'b13a30df-66cc-5640-b64b-483d10d8d286')
BEGIN
  INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
  SELECT 'b13a30df-66cc-5640-b64b-483d10d8d286', N'Defect Rate (LNW, OVF) Cup5', folder_id,
         N'บันทึก Defect Rate (LNW, OVF) ของ Cup 5 — กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง (สูตรเดียวกับไฟล์ Excel ของ QC) · Dashboard: Application → Defect Rate (LNW, OVF)',
         icon, color, status, created_by
  FROM Files WHERE file_id = @fid;
  INSERT INTO FileAccess (file_id, user_id, permission, granted_by, granted_at, expires_at)
    SELECT 'b13a30df-66cc-5640-b64b-483d10d8d286', user_id, permission, granted_by, granted_at, expires_at FROM FileAccess WHERE file_id = @fid;
  IF OBJECT_ID(N'dbo.FileTagAccess', N'U') IS NOT NULL
    INSERT INTO FileTagAccess (file_id, tag_id, permission, granted_by, granted_at, expires_at)
      SELECT 'b13a30df-66cc-5640-b64b-483d10d8d286', tag_id, permission, granted_by, granted_at, expires_at FROM FileTagAccess WHERE file_id = @fid;
  INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
  VALUES ('ff3300e1-cf67-57ad-80e6-003012a3c770', 'b13a30df-66cc-5640-b64b-483d10d8d286', N'Cup5', 0, N'#DC2626', N'{"pasteAddRows":true}', @u);
  INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES
    ('e36308d6-46cf-59a1-9f08-95bff9f4ab36', 'ff3300e1-cf67-57ad-80e6-003012a3c770', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
    ('56ec8e00-13d4-5972-894c-52dfefa57559', 'ff3300e1-cf67-57ad-80e6-003012a3c770', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, NULL, @u),
    ('a83bd993-a919-5929-a3db-6c16e642f13f', 'ff3300e1-cf67-57ad-80e6-003012a3c770', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
    ('ccc4c8df-776d-5f26-8c45-403015903cb3', 'ff3300e1-cf67-57ad-80e6-003012a3c770', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
    ('f04bcd8b-0e06-5c90-a0e5-8cb37c7d5cea', 'ff3300e1-cf67-57ad-80e6-003012a3c770', N'Line', N'varchar', 4, 70, 0, NULL, NULL, NULL, @u),
    ('3679e5f1-765f-559c-9cc3-a9abaa4a7924', 'ff3300e1-cf67-57ad-80e6-003012a3c770', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
    ('0414d0cc-223e-5faa-b1e9-b3bad4b3ec00', 'ff3300e1-cf67-57ad-80e6-003012a3c770', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
    ('5c596a5a-77f1-5f38-924f-c3e063d854db', 'ff3300e1-cf67-57ad-80e6-003012a3c770', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
    ('88c90be5-d18a-5f3d-88a9-ea959cf965e7', 'ff3300e1-cf67-57ad-80e6-003012a3c770', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
    ('88f2393b-ce13-5ae8-a0f1-0d9f33447566', 'ff3300e1-cf67-57ad-80e6-003012a3c770', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#5c596a5a-77f1-5f38-924f-c3e063d854db], [#88c90be5-d18a-5f3d-88a9-ea959cf965e7])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
    ('507989ad-c6e6-5bd6-b9a6-5de6bd1cbbfe', 'ff3300e1-cf67-57ad-80e6-003012a3c770', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#88f2393b-ce13-5ae8-a0f1-0d9f33447566] / [#0414d0cc-223e-5faa-b1e9-b3bad4b3ec00] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
    ('d581aa26-9256-5d25-a5cb-abd903932987', 'ff3300e1-cf67-57ad-80e6-003012a3c770', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#5c596a5a-77f1-5f38-924f-c3e063d854db], 0) / [#0414d0cc-223e-5faa-b1e9-b3bad4b3ec00]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('bc29e378-aa41-558e-973c-02d6ce6bd504', 'ff3300e1-cf67-57ad-80e6-003012a3c770', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#88c90be5-d18a-5f3d-88a9-ea959cf965e7], 0) / [#0414d0cc-223e-5faa-b1e9-b3bad4b3ec00]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('f140e3da-0e8d-5a5f-b723-01f3f5fe54e2', 'ff3300e1-cf67-57ad-80e6-003012a3c770', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#88f2393b-ce13-5ae8-a0f1-0d9f33447566] / [#0414d0cc-223e-5faa-b1e9-b3bad4b3ec00]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u)
END;

-- 2. Cup6
IF NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = '25883b2a-111e-543d-94c5-23e89a0ad943') AND NOT EXISTS (SELECT 1 FROM Files WHERE file_id = '96621111-c159-5a82-9fca-cb1622470c0b')
BEGIN
  INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
  SELECT '96621111-c159-5a82-9fca-cb1622470c0b', N'Defect Rate (LNW, OVF) Cup6', folder_id,
         N'บันทึก Defect Rate (LNW, OVF) ของ Cup 6 — กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง (สูตรเดียวกับไฟล์ Excel ของ QC) · Dashboard: Application → Defect Rate (LNW, OVF)',
         icon, color, status, created_by
  FROM Files WHERE file_id = @fid;
  INSERT INTO FileAccess (file_id, user_id, permission, granted_by, granted_at, expires_at)
    SELECT '96621111-c159-5a82-9fca-cb1622470c0b', user_id, permission, granted_by, granted_at, expires_at FROM FileAccess WHERE file_id = @fid;
  IF OBJECT_ID(N'dbo.FileTagAccess', N'U') IS NOT NULL
    INSERT INTO FileTagAccess (file_id, tag_id, permission, granted_by, granted_at, expires_at)
      SELECT '96621111-c159-5a82-9fca-cb1622470c0b', tag_id, permission, granted_by, granted_at, expires_at FROM FileTagAccess WHERE file_id = @fid;
  INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
  VALUES ('25883b2a-111e-543d-94c5-23e89a0ad943', '96621111-c159-5a82-9fca-cb1622470c0b', N'Cup6', 0, N'#DC2626', N'{"pasteAddRows":true}', @u);
  INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES
    ('5f4bbaab-d582-5fa0-86cf-6bb22427d874', '25883b2a-111e-543d-94c5-23e89a0ad943', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
    ('d1b49874-7fb6-56f3-8e90-5e13bdbbeeef', '25883b2a-111e-543d-94c5-23e89a0ad943', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, NULL, @u),
    ('2be43875-a43b-595e-9fb2-c5d5b08bde1a', '25883b2a-111e-543d-94c5-23e89a0ad943', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
    ('f9cba3dd-7cae-55ca-99a5-de40fff71523', '25883b2a-111e-543d-94c5-23e89a0ad943', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
    ('606ce4a9-c363-564e-96ef-2213d65c10f1', '25883b2a-111e-543d-94c5-23e89a0ad943', N'Line', N'varchar', 4, 70, 0, NULL, NULL, NULL, @u),
    ('7d9fd8bd-83be-5e85-afa2-3563d3aed264', '25883b2a-111e-543d-94c5-23e89a0ad943', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
    ('b27f77b8-a70f-52a5-8d34-36b51bd8ba86', '25883b2a-111e-543d-94c5-23e89a0ad943', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
    ('c434055f-cec5-545f-af64-7ab8807a8a10', '25883b2a-111e-543d-94c5-23e89a0ad943', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
    ('827fb96f-0b94-58b7-bfe7-85789b9a2c58', '25883b2a-111e-543d-94c5-23e89a0ad943', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
    ('72815328-247f-54f6-a156-3805811e7d0f', '25883b2a-111e-543d-94c5-23e89a0ad943', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#c434055f-cec5-545f-af64-7ab8807a8a10], [#827fb96f-0b94-58b7-bfe7-85789b9a2c58])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
    ('73216482-449a-5d30-9893-4841439d1b42', '25883b2a-111e-543d-94c5-23e89a0ad943', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#72815328-247f-54f6-a156-3805811e7d0f] / [#b27f77b8-a70f-52a5-8d34-36b51bd8ba86] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
    ('74969d15-879f-5a35-a465-0850b95e569f', '25883b2a-111e-543d-94c5-23e89a0ad943', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#c434055f-cec5-545f-af64-7ab8807a8a10], 0) / [#b27f77b8-a70f-52a5-8d34-36b51bd8ba86]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('d19b540c-1591-5085-9509-a8cbb723736d', '25883b2a-111e-543d-94c5-23e89a0ad943', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#827fb96f-0b94-58b7-bfe7-85789b9a2c58], 0) / [#b27f77b8-a70f-52a5-8d34-36b51bd8ba86]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('2a08ee22-b37b-5949-83ae-da980e65af2a', '25883b2a-111e-543d-94c5-23e89a0ad943', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#72815328-247f-54f6-a156-3805811e7d0f] / [#b27f77b8-a70f-52a5-8d34-36b51bd8ba86]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u)
END;

-- 2. Cup7
IF NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = 'adb98d39-4a45-5578-89ab-2ac148d485b9') AND NOT EXISTS (SELECT 1 FROM Files WHERE file_id = '5e84eefe-e46f-5dec-9203-7594fb2da49a')
BEGIN
  INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
  SELECT '5e84eefe-e46f-5dec-9203-7594fb2da49a', N'Defect Rate (LNW, OVF) Cup7', folder_id,
         N'บันทึก Defect Rate (LNW, OVF) ของ Cup 7 — กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง (สูตรเดียวกับไฟล์ Excel ของ QC) · Dashboard: Application → Defect Rate (LNW, OVF)',
         icon, color, status, created_by
  FROM Files WHERE file_id = @fid;
  INSERT INTO FileAccess (file_id, user_id, permission, granted_by, granted_at, expires_at)
    SELECT '5e84eefe-e46f-5dec-9203-7594fb2da49a', user_id, permission, granted_by, granted_at, expires_at FROM FileAccess WHERE file_id = @fid;
  IF OBJECT_ID(N'dbo.FileTagAccess', N'U') IS NOT NULL
    INSERT INTO FileTagAccess (file_id, tag_id, permission, granted_by, granted_at, expires_at)
      SELECT '5e84eefe-e46f-5dec-9203-7594fb2da49a', tag_id, permission, granted_by, granted_at, expires_at FROM FileTagAccess WHERE file_id = @fid;
  INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
  VALUES ('adb98d39-4a45-5578-89ab-2ac148d485b9', '5e84eefe-e46f-5dec-9203-7594fb2da49a', N'Cup7', 0, N'#DC2626', N'{"pasteAddRows":true}', @u);
  INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES
    ('5ad84723-e511-5053-a1e0-36673e6028e6', 'adb98d39-4a45-5578-89ab-2ac148d485b9', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
    ('b8740c62-8bf6-5e32-91dd-052d75f54235', 'adb98d39-4a45-5578-89ab-2ac148d485b9', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, NULL, @u),
    ('374e4e53-9242-504c-98be-f6337831ac89', 'adb98d39-4a45-5578-89ab-2ac148d485b9', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
    ('03495813-c9f9-5557-bac4-b1c6f9015e25', 'adb98d39-4a45-5578-89ab-2ac148d485b9', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
    ('800b1607-2936-54db-bec9-f474d240fe9a', 'adb98d39-4a45-5578-89ab-2ac148d485b9', N'Line', N'varchar', 4, 70, 0, NULL, NULL, NULL, @u),
    ('90bf704d-1e73-5ff4-8e39-7fc6b1ace585', 'adb98d39-4a45-5578-89ab-2ac148d485b9', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
    ('7e50e8b9-169a-5554-930a-b58f1fcc0f52', 'adb98d39-4a45-5578-89ab-2ac148d485b9', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
    ('35fd4f04-09ac-5865-b78f-a004fbb4fe7d', 'adb98d39-4a45-5578-89ab-2ac148d485b9', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
    ('1c285a51-284a-5744-a377-6052fd8ff85c', 'adb98d39-4a45-5578-89ab-2ac148d485b9', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
    ('9cc7ae84-f554-5869-9e13-b92b99319f4d', 'adb98d39-4a45-5578-89ab-2ac148d485b9', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#35fd4f04-09ac-5865-b78f-a004fbb4fe7d], [#1c285a51-284a-5744-a377-6052fd8ff85c])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
    ('aed12b11-e499-52fc-be36-61f5898178ef', 'adb98d39-4a45-5578-89ab-2ac148d485b9', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#9cc7ae84-f554-5869-9e13-b92b99319f4d] / [#7e50e8b9-169a-5554-930a-b58f1fcc0f52] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
    ('69d7a203-bfee-5e52-a5c7-02ef24d62382', 'adb98d39-4a45-5578-89ab-2ac148d485b9', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#35fd4f04-09ac-5865-b78f-a004fbb4fe7d], 0) / [#7e50e8b9-169a-5554-930a-b58f1fcc0f52]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('31f6f0eb-c84b-53ff-8595-1bf1526e2d11', 'adb98d39-4a45-5578-89ab-2ac148d485b9', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#1c285a51-284a-5744-a377-6052fd8ff85c], 0) / [#7e50e8b9-169a-5554-930a-b58f1fcc0f52]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('2bb3d272-2095-5fbc-ab0d-005aad48274c', 'adb98d39-4a45-5578-89ab-2ac148d485b9', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#9cc7ae84-f554-5869-9e13-b92b99319f4d] / [#7e50e8b9-169a-5554-930a-b58f1fcc0f52]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u)
END;

-- 2. Cup8
IF NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = '5cb2b368-6e19-54fe-854d-5c2b3a814636') AND NOT EXISTS (SELECT 1 FROM Files WHERE file_id = 'f7231216-20ac-58e4-b430-a9be030746e6')
BEGIN
  INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
  SELECT 'f7231216-20ac-58e4-b430-a9be030746e6', N'Defect Rate (LNW, OVF) Cup8', folder_id,
         N'บันทึก Defect Rate (LNW, OVF) ของ Cup 8 — กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง (สูตรเดียวกับไฟล์ Excel ของ QC) · Dashboard: Application → Defect Rate (LNW, OVF)',
         icon, color, status, created_by
  FROM Files WHERE file_id = @fid;
  INSERT INTO FileAccess (file_id, user_id, permission, granted_by, granted_at, expires_at)
    SELECT 'f7231216-20ac-58e4-b430-a9be030746e6', user_id, permission, granted_by, granted_at, expires_at FROM FileAccess WHERE file_id = @fid;
  IF OBJECT_ID(N'dbo.FileTagAccess', N'U') IS NOT NULL
    INSERT INTO FileTagAccess (file_id, tag_id, permission, granted_by, granted_at, expires_at)
      SELECT 'f7231216-20ac-58e4-b430-a9be030746e6', tag_id, permission, granted_by, granted_at, expires_at FROM FileTagAccess WHERE file_id = @fid;
  INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
  VALUES ('5cb2b368-6e19-54fe-854d-5c2b3a814636', 'f7231216-20ac-58e4-b430-a9be030746e6', N'Cup8', 0, N'#DC2626', N'{"pasteAddRows":true}', @u);
  INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES
    ('e3cffae4-eaaa-51ca-bd8e-5dde0f639156', '5cb2b368-6e19-54fe-854d-5c2b3a814636', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
    ('fea7f53c-53dc-5927-9870-8e7619e1d4cf', '5cb2b368-6e19-54fe-854d-5c2b3a814636', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, NULL, @u),
    ('bb4170c5-1750-5b22-a6ea-7e1ba13ed33a', '5cb2b368-6e19-54fe-854d-5c2b3a814636', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
    ('f22bdc34-1aab-5ea2-b1a0-075cea3e2a94', '5cb2b368-6e19-54fe-854d-5c2b3a814636', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
    ('d5531166-881f-54a1-a0da-c9dc56da53c4', '5cb2b368-6e19-54fe-854d-5c2b3a814636', N'Line', N'varchar', 4, 70, 0, NULL, NULL, NULL, @u),
    ('a6cb11d6-d3e6-5265-beb3-885a7b5953c7', '5cb2b368-6e19-54fe-854d-5c2b3a814636', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
    ('cd5ae0de-8107-5220-a8f0-a9b8949568b3', '5cb2b368-6e19-54fe-854d-5c2b3a814636', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
    ('5fb57bee-d10f-548c-b5b1-126cc462abc7', '5cb2b368-6e19-54fe-854d-5c2b3a814636', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
    ('a020e86c-db54-52e6-8c78-6ded993101f7', '5cb2b368-6e19-54fe-854d-5c2b3a814636', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
    ('414230c7-737d-50a6-b828-50465f4de913', '5cb2b368-6e19-54fe-854d-5c2b3a814636', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#5fb57bee-d10f-548c-b5b1-126cc462abc7], [#a020e86c-db54-52e6-8c78-6ded993101f7])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
    ('dc1affe2-5152-51bc-8f5f-622b28310a59', '5cb2b368-6e19-54fe-854d-5c2b3a814636', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#414230c7-737d-50a6-b828-50465f4de913] / [#cd5ae0de-8107-5220-a8f0-a9b8949568b3] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
    ('b77354f8-f8a7-59ec-b51c-0beaecb33f7a', '5cb2b368-6e19-54fe-854d-5c2b3a814636', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#5fb57bee-d10f-548c-b5b1-126cc462abc7], 0) / [#cd5ae0de-8107-5220-a8f0-a9b8949568b3]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('205db923-3244-5252-81dc-270e143905ae', '5cb2b368-6e19-54fe-854d-5c2b3a814636', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#a020e86c-db54-52e6-8c78-6ded993101f7], 0) / [#cd5ae0de-8107-5220-a8f0-a9b8949568b3]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('b5b60a60-50e5-556b-aae5-f9b5a384d9d8', '5cb2b368-6e19-54fe-854d-5c2b3a814636', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#414230c7-737d-50a6-b828-50465f4de913] / [#cd5ae0de-8107-5220-a8f0-a9b8949568b3]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u)
END;
SELECT N'done' AS result;
