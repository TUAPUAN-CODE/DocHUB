-- DocHUB seed: Defect Rate (LNW, OVF) — one data-entry file per MONTH for every customer together (owner's request 2026-12-24, replaces
--  the files per customer):  Defect Rate (LNW, OVF) / 2026 … 2030 / "1-26" … "12-26" (… "1-30" … "12-30"), one sheet per file.
--  The new column "Customer" says whose row it is; the old free-text column "ลูกค้า" is called "ลูกค้าปลายทาง".
--  1. the year folders and the 60 files (same columns, formulas and paste-rows setting; access = the union of the customer files' access);
--  2. the rows of the customer files are COPIED into the month of their Date (a row without a Date, or outside 2026–2030: the month it was
--     typed), with Customer = the file it came from; who typed it and when are kept;
--  3. the customer files then go to the trash — except one that has data in a column the month files do not have (it stays).
-- Month sheets have fixed ids DEFEC000-<year>-4<month>0-A000-000000000002 (file …0001). Idempotent; skipped until a customer file is there.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;

DECLARE @cust TABLE (ord INT, sheet_id UNIQUEIDENTIFIER, label NVARCHAR(50));
INSERT INTO @cust VALUES
  (1, 'aec49645-d138-55ab-b667-469f9b21b164', N'Soup Cup'), (2, 'dc508286-1fdd-5e6b-a901-cbc042ba5a10', N'Appetizer'),
  (3, '48382688-d427-5bff-b056-b7f2cc1b85c4', N'Selection'), (4, '94be119b-dc8d-5bea-aa73-74c9e5aa8f8c', N'Greenies'),
  (5, 'cb949355-cc73-5cd5-bffd-a7242a635894', N'Nutro'), (6, '54b6efe5-d017-5c76-91c2-f6b9b0c96be9', N'Trio');

-- the folder "Defect Rate (LNW, OVF)": where the customer files are
DECLARE @root UNIQUEIDENTIFIER, @u UNIQUEIDENTIFIER;
SELECT TOP 1 @root = f.folder_id, @u = f.created_by
FROM @cust c JOIN Sheets s ON s.sheet_id = c.sheet_id JOIN Files f ON f.file_id = s.file_id
     JOIN Folders d ON d.folder_id = f.folder_id AND d.is_deleted = 0
ORDER BY f.is_deleted, c.ord;
IF @root IS NULL
  SELECT TOP 1 @root = folder_id, @u = created_by FROM Folders WHERE folder_name = N'Defect Rate (LNW, OVF)' AND is_deleted = 0 ORDER BY created_at;
IF @root IS NULL BEGIN SELECT N'skipped (no user yet: folder not there)' AS result; RETURN; END;

-- the files to take rows from: the customer sheets by id, or (a file the user made again) by name in that folder
DECLARE @src TABLE (ord INT, file_id UNIQUEIDENTIFIER, sheet_id UNIQUEIDENTIFIER, label NVARCHAR(50));
INSERT INTO @src
SELECT c.ord, f.file_id, s.sheet_id, c.label FROM @cust c
  JOIN Sheets s ON s.sheet_id = c.sheet_id AND s.is_deleted = 0 JOIN Files f ON f.file_id = s.file_id AND f.is_deleted = 0;
INSERT INTO @src
SELECT c.ord, f.file_id, s.sheet_id, c.label FROM @cust c
  JOIN Files f ON f.folder_id = @root AND f.is_deleted = 0 AND f.file_name IN (c.label, N'Defect Rate (LNW, OVF) ' + c.label)
  JOIN Sheets s ON s.file_id = f.file_id AND s.is_deleted = 0 AND s.sheet_name = c.label
WHERE NOT EXISTS (SELECT 1 FROM @src x WHERE x.label = c.label);

-- 1. year folders + month files
DECLARE @y INT = 2026, @m INT, @yname NVARCHAR(10), @name NVARCHAR(20), @key NVARCHAR(30);
DECLARE @folder UNIQUEIDENTIFIER, @file UNIQUEIDENTIFIER, @sheet UNIQUEIDENTIFIER, @made INT = 0;
DECLARE @c0 UNIQUEIDENTIFIER, @c1 UNIQUEIDENTIFIER, @c2 UNIQUEIDENTIFIER, @c3 UNIQUEIDENTIFIER, @c4 UNIQUEIDENTIFIER,
        @c5 UNIQUEIDENTIFIER, @c6 UNIQUEIDENTIFIER, @c7 UNIQUEIDENTIFIER, @c8 UNIQUEIDENTIFIER, @c9 UNIQUEIDENTIFIER,
        @c10 UNIQUEIDENTIFIER, @c11 UNIQUEIDENTIFIER, @c12 UNIQUEIDENTIFIER, @c13 UNIQUEIDENTIFIER, @c14 UNIQUEIDENTIFIER;
DECLARE @pd NVARCHAR(40), @lnw NVARCHAR(40), @ovf NVARCHAR(40), @total NVARCHAR(40);

WHILE @y <= 2030
BEGIN
  SET @yname = CAST(@y AS NVARCHAR(10));
  SET @folder = NULL;
  SELECT TOP 1 @folder = folder_id FROM Folders WHERE parent_id = @root AND folder_name = @yname AND is_deleted = 0 ORDER BY created_at;
  IF @folder IS NULL
  BEGIN
    SET @folder = NEWID();
    INSERT INTO Folders (folder_id, folder_name, parent_id, color, icon, sort_order, created_by)
    VALUES (@folder, @yname, @root, N'#DC2626', N'folder', @y, @u);
  END;

  SET @m = 1;
  WHILE @m <= 12
  BEGIN
    SET @name = CAST(@m AS NVARCHAR(2)) + N'-' + RIGHT(@yname, 2);
    SET @key = N'DEFEC000-' + @yname + N'-4' + RIGHT(N'0' + CAST(@m AS NVARCHAR(2)), 2) + N'0-A000-';
    SET @file = CAST(@key + N'000000000001' AS UNIQUEIDENTIFIER);
    SET @sheet = CAST(@key + N'000000000002' AS UNIQUEIDENTIFIER);
    IF NOT EXISTS (SELECT 1 FROM Files WHERE file_id = @file) AND NOT EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = @sheet)
    BEGIN
      INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
      VALUES (@file, @name, @folder,
        N'บันทึก Defect Rate (LNW, OVF) เดือน ' + CAST(@m AS NVARCHAR(2)) + N'/' + @yname + N' ทุกลูกค้า — ช่อง Customer บอกลูกค้า · ช่อง Line บอกไลน์ผลิต (Cup1–Cup11) · กรอกหรือวางจาก Excel ได้ (วางที่ช่อง Date) ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง · Dashboard: Application → Defect Rate (LNW, OVF)',
        N'sheet', N'#DC2626', N'active', @u);
      -- the highest permission a person / tag had on any customer file
      INSERT INTO FileAccess (file_id, user_id, permission, granted_by, granted_at, expires_at)
        SELECT @file, user_id, permission, granted_by, granted_at, expires_at FROM (
          SELECT a.*, ROW_NUMBER() OVER (PARTITION BY a.user_id ORDER BY CASE a.permission WHEN N'manage' THEN 0 WHEN N'write' THEN 1 ELSE 2 END) AS rn
          FROM FileAccess a WHERE a.file_id IN (SELECT file_id FROM @src)) t WHERE t.rn = 1;
      INSERT INTO FileTagAccess (file_id, tag_id, permission, granted_by, granted_at, expires_at)
        SELECT @file, tag_id, permission, granted_by, granted_at, expires_at FROM (
          SELECT a.*, ROW_NUMBER() OVER (PARTITION BY a.tag_id ORDER BY CASE a.permission WHEN N'manage' THEN 0 WHEN N'write' THEN 1 ELSE 2 END) AS rn
          FROM FileTagAccess a WHERE a.file_id IN (SELECT file_id FROM @src)) t WHERE t.rn = 1;

      INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, tab_color, settings_json, created_by)
      VALUES (@sheet, @file, @name, 0, N'#DC2626', N'{"pasteAddRows":true}', @u);

      SELECT @c0 = NEWID(), @c1 = NEWID(), @c2 = NEWID(), @c3 = NEWID(), @c4 = NEWID(), @c5 = NEWID(), @c6 = NEWID(), @c7 = NEWID(),
             @c8 = NEWID(), @c9 = NEWID(), @c10 = NEWID(), @c11 = NEWID(), @c12 = NEWID(), @c13 = NEWID(), @c14 = NEWID();
      SET @pd = LOWER(CAST(@c7 AS NVARCHAR(40))); SET @lnw = LOWER(CAST(@c8 AS NVARCHAR(40)));
      SET @ovf = LOWER(CAST(@c9 AS NVARCHAR(40))); SET @total = LOWER(CAST(@c10 AS NVARCHAR(40)));

      INSERT INTO Columns (column_id, sheet_id, column_name, data_type, display_order, width, is_required, validation_rule, select_options, description, created_by) VALUES
        (@c0, @sheet, N'Customer', N'select', 0, 130, 0, NULL, N'[{"value": "Soup Cup", "label": "Soup Cup", "color": "#0EA5E9"}, {"value": "Appetizer", "label": "Appetizer", "color": "#16A34A"}, {"value": "Selection", "label": "Selection", "color": "#7C3AED"}, {"value": "Greenies", "label": "Greenies", "color": "#EA580C"}, {"value": "Nutro", "label": "Nutro", "color": "#DB2777"}, {"value": "Trio", "label": "Trio", "color": "#CA8A04"}]', N'ลูกค้า (Soup Cup = Sharejoy, Spread, Warw)', @u),
        (@c1, @sheet, N'Date', N'date', 1, 110, 0, NULL, NULL, N'วันที่ผลิต (พิมพ์ 01/09/2026 หรือ 01.09.2026 ก็ได้ — วางจาก Excel ได้)', @u),
        (@c2, @sheet, N'ลูกค้าปลายทาง', N'varchar', 2, 170, 0, NULL, NULL, N'ลูกค้าปลายทาง เช่น Mars-Sharejoy EU (ข้อความอิสระ)', @u),
        (@c3, @sheet, N'Code SAP', N'varchar', 3, 190, 0, NULL, NULL, NULL, @u),
        (@c4, @sheet, N'Short Code', N'varchar', 4, 100, 0, NULL, NULL, NULL, @u),
        (@c5, @sheet, N'Line', N'varchar', 5, 70, 0, NULL, NULL, N'ไลน์ผลิต 1–11 (พิมพ์ 2 หรือ Cup2 ก็ได้ — วางจาก Excel ได้)', @u),
        (@c6, @sheet, N'Shift', N'select', 6, 80, 0, NULL, N'[{"value": "DS", "label": "DS", "color": "#1552F0"}, {"value": "NS", "label": "NS", "color": "#16A34A"}]', N'DS / NS', @u),
        (@c7, @sheet, N'PD Quantity', N'int', 7, 120, 0, NULL, NULL, N'จำนวนที่ผลิต (ใช้เป็นฐานคิด %)', @u),
        (@c8, @sheet, N'LNW', N'int', 8, 90, 0, NULL, NULL, N'Low Net Weight — ชั่งต่ำกว่าน้ำหนักบนฉลาก', @u),
        (@c9, @sheet, N'OVF', N'int', 9, 90, 0, NULL, NULL, N'Over fill — ชั่งเกินน้ำหนักสูงสุด', @u),
        (@c10, @sheet, N'Total Defect', N'int', 10, 120, 0, N'{"formula": {"expr": "SUM([#' + @lnw + N'], [#' + @ovf + N'])"}}', NULL, N'คำนวณอัตโนมัติ = LNW + OVF', @u),
        (@c11, @sheet, N'PPM', N'float', 11, 110, 0, N'{"decimals": 1, "formula": {"expr": "[#' + @total + N'] / [#' + @pd + N'] * 1000000"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity × 1,000,000', @u),
        (@c12, @sheet, N'%LNW', N'float', 12, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#' + @lnw + N'], 0) / [#' + @pd + N']"}}', NULL, N'คำนวณอัตโนมัติ = LNW ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
        (@c13, @sheet, N'%Over NW', N'float', 13, 100, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "COALESCE([#' + @ovf + N'], 0) / [#' + @pd + N']"}}', NULL, N'คำนวณอัตโนมัติ = OVF ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u),
        (@c14, @sheet, N'%Defect rate', N'float', 14, 110, 0, N'{"percent": true, "decimals": 5, "formula": {"expr": "[#' + @total + N'] / [#' + @pd + N']"}}', NULL, N'คำนวณอัตโนมัติ = Total Defect ÷ PD Quantity (แสดงเป็น % เหมือน Excel)', @u);
      SET @made += 1;
    END;
    SET @m += 1;
  END;
  SET @y += 1;
END;

-- 2. copy the rows of the customer files into the month of their Date
CREATE TABLE #move (old_row UNIQUEIDENTIFIER PRIMARY KEY, new_row UNIQUEIDENTIFIER NOT NULL, target UNIQUEIDENTIFIER NOT NULL,
                    label NVARCHAR(50) NOT NULL, d DATETIME2 NULL, ord INT NOT NULL, row_order INT NOT NULL);
INSERT INTO #move (old_row, new_row, target, label, d, ord, row_order)
SELECT r.row_id, NEWID(),
       CAST(N'DEFEC000-' + CAST(YEAR(k.moment) AS NVARCHAR(4)) + N'-4' + RIGHT(N'0' + CAST(MONTH(k.moment) AS NVARCHAR(2)), 2) + N'0-A000-000000000002' AS UNIQUEIDENTIFIER),
       x.label, dt.d, x.ord, r.row_order
FROM @src x
JOIN Rows r ON r.sheet_id = x.sheet_id AND r.is_deleted = 0
OUTER APPLY (SELECT TOP 1 c.value_date AS d FROM Cells c JOIN Columns col ON col.column_id = c.column_id
             WHERE c.row_id = r.row_id AND col.column_name = N'Date' AND col.is_deleted = 0) dt
CROSS APPLY (SELECT CASE WHEN YEAR(dt.d) BETWEEN 2026 AND 2030 THEN dt.d
                         WHEN DATEADD(HOUR, 7, r.created_at) < '2026-01-01' THEN CAST('2026-01-01' AS DATETIME2)
                         WHEN DATEADD(HOUR, 7, r.created_at) >= '2031-01-01' THEN CAST('2030-12-31' AS DATETIME2)
                         ELSE DATEADD(HOUR, 7, r.created_at) END AS moment) k
-- a row with nothing typed in it is not carried over
WHERE EXISTS (SELECT 1 FROM Cells c WHERE c.row_id = r.row_id
              AND (NULLIF(c.value_text, N'') IS NOT NULL OR c.value_int IS NOT NULL OR c.value_float IS NOT NULL OR c.value_date IS NOT NULL));

INSERT INTO Rows (row_id, sheet_id, row_order, created_by, created_at, updated_by, updated_at)
SELECT m.new_row, m.target,
       COALESCE((SELECT MAX(o.row_order) FROM Rows o WHERE o.sheet_id = m.target), 0) + ROW_NUMBER() OVER (PARTITION BY m.target ORDER BY m.d, m.ord, m.row_order),
       r.created_by, r.created_at, r.updated_by, r.updated_at
FROM #move m JOIN Rows r ON r.row_id = m.old_row;

INSERT INTO Cells (row_id, column_id, value_text, value_int, value_float, value_date, value_bool, value_json, updated_by, updated_at)
SELECT m.new_row, n.column_id, c.value_text, c.value_int, c.value_float, c.value_date, c.value_bool, c.value_json, c.updated_by, c.updated_at
FROM #move m
JOIN Cells c ON c.row_id = m.old_row
JOIN Columns o ON o.column_id = c.column_id AND o.is_deleted = 0
JOIN Columns n ON n.sheet_id = m.target AND n.is_deleted = 0 AND n.column_name <> N'Customer'
  AND n.column_name = CASE WHEN LTRIM(RTRIM(o.column_name)) = N'ลูกค้า' THEN N'ลูกค้าปลายทาง' ELSE LTRIM(RTRIM(o.column_name)) END;

INSERT INTO Cells (row_id, column_id, value_text, updated_by)
SELECT m.new_row, n.column_id, m.label, @u
FROM #move m JOIN Columns n ON n.sheet_id = m.target AND n.column_name = N'Customer' AND n.is_deleted = 0;

-- 3. the customer files → trash (kept when they hold data in a column of their own, which the month files do not have)
UPDATE f SET is_deleted = 1, deleted_at = SYSUTCDATETIME(), deleted_by = @u, updated_at = SYSUTCDATETIME()
FROM Files f
WHERE f.is_deleted = 0 AND f.file_id IN (SELECT file_id FROM @src)
  AND NOT EXISTS (SELECT 1 FROM Sheets s JOIN Columns col ON col.sheet_id = s.sheet_id AND col.is_deleted = 0
                  JOIN Cells c ON c.column_id = col.column_id JOIN Rows r ON r.row_id = c.row_id AND r.is_deleted = 0
                  WHERE s.file_id = f.file_id AND s.is_deleted = 0
                    AND LTRIM(RTRIM(col.column_name)) NOT IN (N'Date', N'ลูกค้า', N'Code SAP', N'Short Code', N'Line', N'Shift', N'PD Quantity', N'LNW', N'OVF',
                                                             N'Total Defect', N'PPM', N'%LNW', N'%Over NW', N'%Defect rate')
                    AND (NULLIF(c.value_text, N'') IS NOT NULL OR c.value_int IS NOT NULL OR c.value_float IS NOT NULL OR c.value_date IS NOT NULL));

DECLARE @moved INT = (SELECT COUNT(*) FROM #move);
DROP TABLE #move;
SELECT N'done: ' + CAST(@made AS NVARCHAR(10)) + N' month files, ' + CAST(@moved AS NVARCHAR(20)) + N' rows copied' AS result;
