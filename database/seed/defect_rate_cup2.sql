-- DocHUB seed: "Defect Rate (LNW, OVF) Cup2" — structure only (no data): the data-entry table for the Cup 2 defect rate (LNW, OVF), same columns and formulas as the QC Excel
-- (Excel: a blank LNW / OVF counts as 0, so those two use COALESCE) (Total Defect = LNW+OVF · PPM = Total/PD×1,000,000 · %LNW = LNW/PD · %Over NW = OVF/PD · %Defect rate = Total/PD; the three % columns hold the ratio like Excel and are shown as % — validation.percent).
-- Inserted automatically at start-up (src/scripts/migrate.ts → applySeeds), once per database (table AppliedSeeds);
-- skipped when the file is already there (same file id, or a live file with the name below). Folder: "Defect Rate (LNW, OVF) Cup2" (an existing one is re-used).
-- The dashboard page /defect-rate-cup2 (server/src/modules/defectCup2) reads the rows of this sheet.
SET NOCOUNT ON;
IF EXISTS (SELECT 1 FROM Files WHERE file_id = '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b201')
   OR EXISTS (SELECT 1 FROM Files WHERE is_deleted = 0 AND file_name = N'Defect Rate (LNW, OVF) Cup2')
BEGIN SELECT N'skipped (already there)' AS result; RETURN; END;

DECLARE @u UNIQUEIDENTIFIER = (SELECT TOP 1 u.user_id FROM Users u JOIN UserRoles ur ON ur.user_id = u.user_id JOIN Roles r ON r.role_id = ur.role_id
                               WHERE r.role_name = N'admin' AND u.is_active = 1 ORDER BY u.created_at);
IF @u IS NULL SET @u = (SELECT TOP 1 user_id FROM Users WHERE is_active = 1 ORDER BY created_at);
IF @u IS NULL BEGIN SELECT N'skipped (no user yet)' AS result; RETURN; END;

DECLARE @folder UNIQUEIDENTIFIER = (SELECT TOP 1 folder_id FROM Folders WHERE is_deleted = 0 AND parent_id IS NULL AND folder_name = N'Defect Rate (LNW, OVF) Cup2' ORDER BY created_at);
IF @folder IS NULL BEGIN SET @folder = NEWID(); INSERT INTO Folders (folder_id, folder_name, parent_id, created_by) VALUES (@folder, N'Defect Rate (LNW, OVF) Cup2', NULL, @u); END;

INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
VALUES ('5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b201', N'Defect Rate (LNW, OVF) Cup2', @folder, N'บันทึก Defect Rate (LNW, OVF) ของ Cup 2 — กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้อัตโนมัติ', N'sheet', N'#DC2626', N'active', @u);

INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, created_by)
VALUES ('5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b201', N'Cup2', 0, N'#DC2626', @u);

INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES
  ('598a2470-2b28-56b7-9e33-61dbb1897d83', '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', N'Date', N'date', 0, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
  ('51c1fec4-8eeb-50fa-bbfd-15d27f020fdb', '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', N'ลูกค้า', N'varchar', 1, 170, 0, NULL, NULL, NULL, @u),
  ('e423f669-2743-543b-85f8-b40d78191d63', '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', N'Code SAP', N'varchar', 2, 190, 0, NULL, NULL, NULL, @u),
  ('4cdd3778-418c-5263-91d0-73a120abad04', '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', N'Short Code', N'varchar', 3, 100, 0, NULL, NULL, NULL, @u),
  ('769fa2a7-6501-5f78-8cb3-123179d09b3e', '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', N'Line', N'varchar', 4, 70, 0, NULL, NULL, NULL, @u),
  ('89da1a58-ec5d-544c-a857-cd23538c4075', '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', N'Shift', N'select', 5, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
  ('f19b94ae-acab-5ee0-81ac-598069c97c0b', '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', N'PD Quantity', N'int', 6, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
  ('de6466f5-5837-5632-8c40-627b9562cfad', '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', N'LNW', N'int', 7, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
  ('bf207108-6233-5443-bdd0-8fecf798ae85', '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', N'OVF', N'int', 8, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
  ('7e544c46-c211-57aa-85e0-cf0492641ef6', '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', N'Total Defect', N'int', 9, 120, 0, N'{"formula": {"expr": "SUM([#de6466f5-5837-5632-8c40-627b9562cfad], [#bf207108-6233-5443-bdd0-8fecf798ae85])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
  ('cb420a36-d864-55f6-80ed-8a1e072204c8', '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', N'PPM', N'float', 10, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#7e544c46-c211-57aa-85e0-cf0492641ef6] / [#f19b94ae-acab-5ee0-81ac-598069c97c0b] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
  ('d8e5b633-17c3-5b43-a51f-fe7d75756edb', '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', N'%LNW', N'float', 11, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#de6466f5-5837-5632-8c40-627b9562cfad], 0) / [#f19b94ae-acab-5ee0-81ac-598069c97c0b]"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
  ('6fe3d9d7-0a9e-50d9-be5e-649e29690706', '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', N'%Over NW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#bf207108-6233-5443-bdd0-8fecf798ae85], 0) / [#f19b94ae-acab-5ee0-81ac-598069c97c0b]"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
  ('8a6bde2a-aa8d-5f4c-afa1-dfcd6d819a3a', '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202', N'%Defect rate', N'float', 13, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#7e544c46-c211-57aa-85e0-cf0492641ef6] / [#f19b94ae-acab-5ee0-81ac-598069c97c0b]"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u);

SELECT N'inserted' AS result;
