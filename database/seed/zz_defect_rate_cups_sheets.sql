-- DocHUB seed: Defect Rate (LNW, OVF) — one file for every cup.
--  1. the folder and the file "Defect Rate (LNW, OVF) Cup2" are renamed "Defect Rate (LNW, OVF)" (a name the users changed is left alone);
--  2. sheets Cup3 and Cup9 are added next to Cup2: same columns, formulas (Total Defect, PPM, %LNW, %Over NW, %Defect rate) and paste-rows setting as Cup2
--     (structure only, no data). The dashboard /defect-rate reads the rows of the sheets (Cup3 also adds the scale database).
-- Idempotent; skipped until the file of defect_rate_cup2.sql exists (it waits for the first user).
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @fid UNIQUEIDENTIFIER = (SELECT TOP 1 f.file_id FROM Files f JOIN Sheets s ON s.file_id = f.file_id AND s.is_deleted = 0 WHERE f.is_deleted = 0
  AND (s.sheet_id = '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202' OR (f.file_name IN (N'Defect Rate (LNW, OVF) Cup2', N'Defect Rate (LNW, OVF)') AND s.sheet_name = N'Cup2'))
  ORDER BY CASE WHEN s.sheet_id = '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202' THEN 0 ELSE 1 END);
IF @fid IS NULL BEGIN SELECT N'skipped (no user yet: file not there)' AS result; RETURN; END;
DECLARE @u UNIQUEIDENTIFIER = (SELECT created_by FROM Files WHERE file_id = @fid);
DECLARE @folder UNIQUEIDENTIFIER = (SELECT folder_id FROM Files WHERE file_id = @fid);

UPDATE Files SET file_name = N'Defect Rate (LNW, OVF)', description = N'บันทึก Defect Rate (LNW, OVF) ของแต่ละ Cup — ชีต Cup2 / Cup3 / Cup9 กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้อัตโนมัติ', updated_at = SYSUTCDATETIME()
WHERE file_id = @fid AND file_name = N'Defect Rate (LNW, OVF) Cup2';
UPDATE Folders SET folder_name = N'Defect Rate (LNW, OVF)', updated_at = SYSUTCDATETIME() WHERE folder_id = @folder AND folder_name = N'Defect Rate (LNW, OVF) Cup2';

IF NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624' OR (file_id = @fid AND sheet_name = N'Cup3' AND is_deleted = 0))
BEGIN
  INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
  VALUES ('2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', @fid, N'Cup3', 1, N'#DC2626', N'{"pasteAddRows":true}', @u);
  INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES    ('8da222ff-c0a2-588f-a360-87a8c06b7a12', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
    ('6ee96915-65c6-57b5-af98-d231a1b6b9d7', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, NULL, @u),
    ('ee17215a-6965-5340-ad21-90f521aaa593', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
    ('fb2c62cf-89de-5dbb-9c5e-a98bba75cbb5', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
    ('170f9496-1d2e-5d7a-bb7c-d7714226c914', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', N'Line', N'varchar', 4, 70, 0, NULL, NULL, NULL, @u),
    ('62a21a71-80ee-51df-88ee-68b4ba0ee9d1', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
    ('728c75c6-b348-59c0-ab1c-b10fcea3bfab', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
    ('22f9d697-e3a3-59a0-a6f4-6600121cba7b', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
    ('89165088-f4b8-50ae-9355-8526a35b47a2', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
    ('e20333d8-4e57-57d8-a9b5-ee48c91c3e8c', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#22f9d697-e3a3-59a0-a6f4-6600121cba7b], [#89165088-f4b8-50ae-9355-8526a35b47a2])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
    ('c5c25969-169d-55a0-858d-b2738e2ffbb2', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#e20333d8-4e57-57d8-a9b5-ee48c91c3e8c] / [#728c75c6-b348-59c0-ab1c-b10fcea3bfab] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
    ('0bd9be4c-7ed0-5d53-b61d-2b3a95d4c313', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#22f9d697-e3a3-59a0-a6f4-6600121cba7b], 0) / [#728c75c6-b348-59c0-ab1c-b10fcea3bfab]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('7d8b0936-1dc3-5ca8-9d65-71875f0b7c0c', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#89165088-f4b8-50ae-9355-8526a35b47a2], 0) / [#728c75c6-b348-59c0-ab1c-b10fcea3bfab]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('0b8bb19c-96ff-5c4f-b3bb-f351abb54442', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#e20333d8-4e57-57d8-a9b5-ee48c91c3e8c] / [#728c75c6-b348-59c0-ab1c-b10fcea3bfab]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u);
END;

IF NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f' OR (file_id = @fid AND sheet_name = N'Cup9' AND is_deleted = 0))
BEGIN
  INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
  VALUES ('7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', @fid, N'Cup9', 2, N'#DC2626', N'{"pasteAddRows":true}', @u);
  INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES    ('eed2005c-97bc-58c7-b3b9-226f651b2754', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
    ('dc3a02aa-2a1f-5d98-a476-c483ab19a3ed', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, NULL, @u),
    ('32ad00d8-1c1b-5ae2-aaa5-29aa80635a7e', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
    ('57042b34-d8e9-5a0a-b9da-7df0d51ad8dd', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
    ('dd6cf29b-0785-5474-bfba-f1bd7498f18c', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', N'Line', N'varchar', 4, 70, 0, NULL, NULL, NULL, @u),
    ('d2303697-ab1b-5752-bb54-3540409b5016', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
    ('0941b9b2-5f29-5de6-99cb-7ed662cffe9e', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
    ('ab495041-49f7-5a22-aa57-7e17400cdd32', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
    ('cf8ffea8-02f1-52da-95c3-ff127e32e620', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
    ('e24edce1-92fe-5bff-9de2-cd58bdd0d8de', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#ab495041-49f7-5a22-aa57-7e17400cdd32], [#cf8ffea8-02f1-52da-95c3-ff127e32e620])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
    ('355e49c0-d875-54ac-bbfa-7fe2357c4df1', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#e24edce1-92fe-5bff-9de2-cd58bdd0d8de] / [#0941b9b2-5f29-5de6-99cb-7ed662cffe9e] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
    ('0d127575-0f22-5561-83c1-ea658767a78e', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#ab495041-49f7-5a22-aa57-7e17400cdd32], 0) / [#0941b9b2-5f29-5de6-99cb-7ed662cffe9e]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('36e378c7-30c0-53b3-a975-62dc61a37bf9', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#cf8ffea8-02f1-52da-95c3-ff127e32e620], 0) / [#0941b9b2-5f29-5de6-99cb-7ed662cffe9e]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
    ('b09f1411-4ce1-5375-a3c9-c4909870d554', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#e24edce1-92fe-5bff-9de2-cd58bdd0d8de] / [#0941b9b2-5f29-5de6-99cb-7ed662cffe9e]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u);
END;
SELECT N'done' AS result;
