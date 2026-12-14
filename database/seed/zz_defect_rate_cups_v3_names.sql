-- DocHUB seed: Defect Rate (LNW, OVF) — product names on the cups + two new cups (owner's request 2026-12).
--  1. the files get the product in their name (only while they still have the name the earlier seeds gave — a name the users chose is left alone):
--       "Defect Rate (LNW, OVF) Cup2" → "… Cup2 Sharejoy" · "… Cup3" → "… Cup3 Sharejoy" · "… Cup9" → "… Cup9 Appetizer"
--     (the dashboard calls the scale-database view of Cup 3 "Cup3 Appetizer"; it has no file)
--  2. new files "Defect Rate (LNW, OVF) Cup10 Nuto-Selection" and "… Cup11 Nuto-Selection" in the same folder, each with one sheet (Cup10 / Cup11)
--     with the same columns, formulas and paste-rows setting as Cup2 / Cup9 (structure only, no data); file access (users + tags) copied from the Cup2 file.
-- Idempotent; skipped until the Cup2 sheet exists.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @fid UNIQUEIDENTIFIER = (SELECT TOP 1 f.file_id FROM Files f JOIN Sheets s ON s.file_id = f.file_id AND s.is_deleted = 0 WHERE f.is_deleted = 0
  AND (s.sheet_id = '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202' OR (f.file_name IN (N'Defect Rate (LNW, OVF) Cup2', N'Defect Rate (LNW, OVF)') AND s.sheet_name = N'Cup2'))
  ORDER BY CASE WHEN s.sheet_id = '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202' THEN 0 ELSE 1 END);
IF @fid IS NULL BEGIN SELECT N'skipped (no user yet: file not there)' AS result; RETURN; END;
DECLARE @u UNIQUEIDENTIFIER = (SELECT created_by FROM Files WHERE file_id = @fid);

-- 1. product names
UPDATE f SET file_name = n.new_name, description = REPLACE(f.description, n.old_cup, n.new_cup), updated_at = SYSUTCDATETIME()
FROM Files f JOIN Sheets s ON s.file_id = f.file_id
JOIN (VALUES ('5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', N'Defect Rate (LNW, OVF) Cup2', N'Defect Rate (LNW, OVF) Cup2 Sharejoy', N'Cup 2 ', N'Cup 2 Sharejoy '),
             ('2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', N'Defect Rate (LNW, OVF) Cup3', N'Defect Rate (LNW, OVF) Cup3 Sharejoy', N'Cup 3 ', N'Cup 3 Sharejoy '),
             ('7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', N'Defect Rate (LNW, OVF) Cup9', N'Defect Rate (LNW, OVF) Cup9 Appetizer', N'Cup 9 ', N'Cup 9 Appetizer ')) n (sheet_id, old_name, new_name, old_cup, new_cup)
  ON s.sheet_id = n.sheet_id AND f.file_name = n.old_name
WHERE f.is_deleted = 0;

-- 2. Cup10 Nuto/Selection
IF NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = 'e1f93e17-e9ee-58bb-a36c-138602a595d2') AND NOT EXISTS (SELECT 1 FROM Files WHERE file_id = '2839b24f-85d8-51a2-9c40-04a954ed6597')
BEGIN
  INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
  SELECT '2839b24f-85d8-51a2-9c40-04a954ed6597', N'Defect Rate (LNW, OVF) Cup10 Nuto-Selection', folder_id,
         N'บันทึก Defect Rate (LNW, OVF) ของ Cup 10 Nuto/Selection — กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง (สูตรเดียวกับไฟล์ Excel ของ QC) · Dashboard: Application → Defect Rate (LNW, OVF)',
         icon, color, status, created_by
  FROM Files WHERE file_id = @fid;
  INSERT INTO FileAccess (file_id, user_id, permission, granted_by, granted_at, expires_at)
    SELECT '2839b24f-85d8-51a2-9c40-04a954ed6597', user_id, permission, granted_by, granted_at, expires_at FROM FileAccess WHERE file_id = @fid;
  IF OBJECT_ID(N'dbo.FileTagAccess', N'U') IS NOT NULL
    INSERT INTO FileTagAccess (file_id, tag_id, permission, granted_by, granted_at, expires_at)
      SELECT '2839b24f-85d8-51a2-9c40-04a954ed6597', tag_id, permission, granted_by, granted_at, expires_at FROM FileTagAccess WHERE file_id = @fid;
  INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
  VALUES ('e1f93e17-e9ee-58bb-a36c-138602a595d2', '2839b24f-85d8-51a2-9c40-04a954ed6597', N'Cup10', 0, N'#DC2626', N'{"pasteAddRows":true}', @u);
  INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES
    ('9c1a3726-803e-5f37-9470-4de16383b168', 'e1f93e17-e9ee-58bb-a36c-138602a595d2', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
    ('e4185f19-65c7-565c-9eaf-59399de49f8a', 'e1f93e17-e9ee-58bb-a36c-138602a595d2', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, NULL, @u),
    ('1904fec3-d17a-5c4f-9eab-83d1b15bf826', 'e1f93e17-e9ee-58bb-a36c-138602a595d2', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
    ('3dc63573-cc6f-5cbf-8a8a-14a26c7461f6', 'e1f93e17-e9ee-58bb-a36c-138602a595d2', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
    ('33036b2e-c715-563f-bc3d-9c9c19894a4c', 'e1f93e17-e9ee-58bb-a36c-138602a595d2', N'Line', N'varchar', 4, 70, 0, NULL, NULL, NULL, @u),
    ('d407e47d-c56e-5cf5-87d5-8a701dc5d7c3', 'e1f93e17-e9ee-58bb-a36c-138602a595d2', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
    ('b9c56399-f859-5564-8adf-71a6fbbde92e', 'e1f93e17-e9ee-58bb-a36c-138602a595d2', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
    ('d84ef3ba-55ce-5258-a8b4-9af9cdfac0d7', 'e1f93e17-e9ee-58bb-a36c-138602a595d2', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
    ('a5856c67-1269-5dea-9df5-891f0b7e947b', 'e1f93e17-e9ee-58bb-a36c-138602a595d2', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
    ('b42a7370-7c2f-558b-b918-be0405bc50be', 'e1f93e17-e9ee-58bb-a36c-138602a595d2', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#d84ef3ba-55ce-5258-a8b4-9af9cdfac0d7], [#a5856c67-1269-5dea-9df5-891f0b7e947b])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
    ('94d4be70-18b9-588b-a005-c471732a5712', 'e1f93e17-e9ee-58bb-a36c-138602a595d2', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#b42a7370-7c2f-558b-b918-be0405bc50be] / [#b9c56399-f859-5564-8adf-71a6fbbde92e] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
    ('e9237130-4cf7-5ad7-abe0-048688e743b9', 'e1f93e17-e9ee-58bb-a36c-138602a595d2', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#d84ef3ba-55ce-5258-a8b4-9af9cdfac0d7], 0) / [#b9c56399-f859-5564-8adf-71a6fbbde92e]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('4d9fe229-0bd0-568d-85da-3f4fe705ba25', 'e1f93e17-e9ee-58bb-a36c-138602a595d2', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#a5856c67-1269-5dea-9df5-891f0b7e947b], 0) / [#b9c56399-f859-5564-8adf-71a6fbbde92e]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('2a4273a6-3fac-58b2-b2a0-51cb07a7d1b3', 'e1f93e17-e9ee-58bb-a36c-138602a595d2', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#b42a7370-7c2f-558b-b918-be0405bc50be] / [#b9c56399-f859-5564-8adf-71a6fbbde92e]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u)
END;

-- 2. Cup11 Nuto/Selection
IF NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = '1079f3ae-f096-585d-a324-69608873d2b7') AND NOT EXISTS (SELECT 1 FROM Files WHERE file_id = 'ece1b4f9-ea34-5bfa-8928-b394850ffecc')
BEGIN
  INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
  SELECT 'ece1b4f9-ea34-5bfa-8928-b394850ffecc', N'Defect Rate (LNW, OVF) Cup11 Nuto-Selection', folder_id,
         N'บันทึก Defect Rate (LNW, OVF) ของ Cup 11 Nuto/Selection — กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง (สูตรเดียวกับไฟล์ Excel ของ QC) · Dashboard: Application → Defect Rate (LNW, OVF)',
         icon, color, status, created_by
  FROM Files WHERE file_id = @fid;
  INSERT INTO FileAccess (file_id, user_id, permission, granted_by, granted_at, expires_at)
    SELECT 'ece1b4f9-ea34-5bfa-8928-b394850ffecc', user_id, permission, granted_by, granted_at, expires_at FROM FileAccess WHERE file_id = @fid;
  IF OBJECT_ID(N'dbo.FileTagAccess', N'U') IS NOT NULL
    INSERT INTO FileTagAccess (file_id, tag_id, permission, granted_by, granted_at, expires_at)
      SELECT 'ece1b4f9-ea34-5bfa-8928-b394850ffecc', tag_id, permission, granted_by, granted_at, expires_at FROM FileTagAccess WHERE file_id = @fid;
  INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
  VALUES ('1079f3ae-f096-585d-a324-69608873d2b7', 'ece1b4f9-ea34-5bfa-8928-b394850ffecc', N'Cup11', 0, N'#DC2626', N'{"pasteAddRows":true}', @u);
  INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES
    ('ee588421-e2e7-58cb-b2d6-a233ab71a229', '1079f3ae-f096-585d-a324-69608873d2b7', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
    ('6dd9b195-d299-5573-878e-00835636623c', '1079f3ae-f096-585d-a324-69608873d2b7', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, NULL, @u),
    ('3e2caf40-1737-54f9-ba98-119080e209a6', '1079f3ae-f096-585d-a324-69608873d2b7', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
    ('44dbbad0-f75e-5d2d-a052-7dddaf085ce5', '1079f3ae-f096-585d-a324-69608873d2b7', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
    ('bb25768f-cf22-528a-b558-2e9abd3420ab', '1079f3ae-f096-585d-a324-69608873d2b7', N'Line', N'varchar', 4, 70, 0, NULL, NULL, NULL, @u),
    ('e62ae568-f7e7-5e30-8beb-6fe12db8aee4', '1079f3ae-f096-585d-a324-69608873d2b7', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
    ('2ed12ba8-9a15-58cd-86b5-a4ef5ea6d9fd', '1079f3ae-f096-585d-a324-69608873d2b7', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
    ('8e440a55-17fc-5d98-be4a-a5720005b173', '1079f3ae-f096-585d-a324-69608873d2b7', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
    ('35b41596-ab3e-507b-b45c-7c55cb96ff09', '1079f3ae-f096-585d-a324-69608873d2b7', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
    ('71987e7e-1ec9-515f-9f5f-2ade55c93104', '1079f3ae-f096-585d-a324-69608873d2b7', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#8e440a55-17fc-5d98-be4a-a5720005b173], [#35b41596-ab3e-507b-b45c-7c55cb96ff09])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
    ('976be6f9-acfe-5e8b-bed5-709255c3f2d5', '1079f3ae-f096-585d-a324-69608873d2b7', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#71987e7e-1ec9-515f-9f5f-2ade55c93104] / [#2ed12ba8-9a15-58cd-86b5-a4ef5ea6d9fd] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
    ('63383d59-b8f1-52aa-b4bf-96eec59cf54f', '1079f3ae-f096-585d-a324-69608873d2b7', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#8e440a55-17fc-5d98-be4a-a5720005b173], 0) / [#2ed12ba8-9a15-58cd-86b5-a4ef5ea6d9fd]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('0d34e1ea-a944-581b-896a-0adcc1c62932', '1079f3ae-f096-585d-a324-69608873d2b7', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#35b41596-ab3e-507b-b45c-7c55cb96ff09], 0) / [#2ed12ba8-9a15-58cd-86b5-a4ef5ea6d9fd]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('697d76bf-960c-5371-b738-c2454636e99f', '1079f3ae-f096-585d-a324-69608873d2b7', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#71987e7e-1ec9-515f-9f5f-2ade55c93104] / [#2ed12ba8-9a15-58cd-86b5-a4ef5ea6d9fd]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u)
END;
SELECT N'done' AS result;
