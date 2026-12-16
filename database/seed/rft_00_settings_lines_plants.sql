-- DocHUB seed: plants of the lines in the sheet "ไลน์" of the file "RFT ตั้งค่า" (owner's list of 2026-12-16: line_name / โรง).
-- The sheet wins over the start-up list in the code, and it still held FD = "FD", Big Spout = PF1 and no plant for Auto C+D / Pouch Jerky / Dollop,
-- so those rows stayed out of the PF1 / PF2 pages ("ไม่รู้โรง/ชนิด"). Sets the plant of every line below to the owner's value (Auto C+D = PF1:
-- C and D are PF1) and adds a line that is missing from the sheet. Every change is written to CellHistory. Written by hand (master data, no company figures).
-- Runs once after rft_00_settings.sql.
SET NOCOUNT ON;
DECLARE @u UNIQUEIDENTIFIER = (SELECT TOP 1 u.user_id FROM Users u JOIN UserRoles r ON r.user_id = u.user_id WHERE u.is_active = 1 AND r.role_id IN (3, 4) ORDER BY r.role_id, u.created_at);
IF @u IS NULL BEGIN SELECT N'skipped (no user yet)' AS result; RETURN; END;
IF NOT EXISTS (SELECT 1 FROM AppliedSeeds WHERE seed_name = N'rft_00_settings.sql') BEGIN SELECT N'skipped (no user yet): rft_00_settings.sql not applied yet' AS result; RETURN; END;
DECLARE @f UNIQUEIDENTIFIER = (SELECT TOP 1 file_id FROM Files WHERE file_name = N'RFT ตั้งค่า' AND is_deleted = 0 ORDER BY created_at);
DECLARE @s UNIQUEIDENTIFIER = (SELECT TOP 1 sheet_id FROM Sheets WHERE file_id = @f AND sheet_name = N'ไลน์' AND is_deleted = 0);
IF @s IS NULL BEGIN SELECT N'skipped (no user yet): sheet ไลน์ not found' AS result; RETURN; END;
DECLARE @cName UNIQUEIDENTIFIER = (SELECT TOP 1 column_id FROM Columns WHERE sheet_id = @s AND column_name = N'ชื่อไลน์' AND is_deleted = 0);
DECLARE @cId UNIQUEIDENTIFIER = (SELECT TOP 1 column_id FROM Columns WHERE sheet_id = @s AND column_name = N'line_id' AND is_deleted = 0);
DECLARE @cType UNIQUEIDENTIFIER = (SELECT TOP 1 column_id FROM Columns WHERE sheet_id = @s AND column_name = N'ประเภท' AND is_deleted = 0);
DECLARE @cPlant UNIQUEIDENTIFIER = (SELECT TOP 1 column_id FROM Columns WHERE sheet_id = @s AND column_name = N'โรง' AND is_deleted = 0);
DECLARE @cPkg UNIQUEIDENTIFIER = (SELECT TOP 1 column_id FROM Columns WHERE sheet_id = @s AND column_name = N'นับเป็น PKG' AND is_deleted = 0);
IF @cName IS NULL OR @cPlant IS NULL BEGIN SELECT N'skipped (no user yet): columns of ไลน์ not found' AS result; RETURN; END;
CREATE TABLE #want (ord INT, name NVARCHAR(100) COLLATE DATABASE_DEFAULT, line_id INT, typ NVARCHAR(40) COLLATE DATABASE_DEFAULT, plant NVARCHAR(10) COLLATE DATABASE_DEFAULT, pkg NVARCHAR(20) COLLATE DATABASE_DEFAULT, k NVARCHAR(100) COLLATE DATABASE_DEFAULT);
INSERT INTO #want (ord, name, line_id, typ, plant, pkg) VALUES
  (0, N'Cup1', 2, N'Cup', N'PF1', N'Cup'),
  (1, N'Cup2', 3, N'Cup', N'PF1', N'Cup'),
  (2, N'Cup3', 4, N'Cup', N'PF1', N'Cup'),
  (3, N'Cup4', 5, N'Cup', N'PF1', N'Cup'),
  (4, N'Cup5', 6, N'Cup', N'PF1', N'Cup'),
  (5, N'Cup6', 7, N'Cup', N'PF2', N'Cup'),
  (6, N'Cup7', 8, N'Cup', N'PF2', N'Cup'),
  (7, N'Cup9', 9, N'Cup', N'PF1', N'Cup'),
  (8, N'Can F', 16, N'Can', N'PF1', N'Can'),
  (9, N'Can K', 17, N'Can', N'PF1', N'Can'),
  (10, N'Can P', 18, N'Can', N'PF2', N'Can'),
  (11, N'Can R', 19, N'Can', N'PF2', N'Can'),
  (12, N'Can T', 20, N'Can', N'PF2', N'Can'),
  (13, N'Can U', 21, N'Can', N'PF2', N'Can'),
  (14, N'Can Y', 23, N'Can', N'PF2', N'Can'),
  (15, N'Can Z', 24, N'Can', N'PF2', N'Can'),
  (16, N'Pouch PF2', 33, N'Pouch', N'PF2', N'Pouch'),
  (17, N'Pouch Sachet', 34, N'Pouch', N'PF1', N'Sachet'),
  (18, N'Pouch Spout 1', 35, N'Pouch', N'PF1', N'Spout'),
  (19, N'Cup10', 43, N'Cup', N'PF1', N'Cup'),
  (20, N'Cup11', 44, N'Cup', N'PF1', N'Cup'),
  (21, N'Cup12', 45, N'Cup', N'PF1', N'Cup'),
  (22, N'Cup13', 46, N'Cup', N'PF1', N'Cup'),
  (23, N'Can B', 49, N'Can', N'PF1', N'Can'),
  (24, N'Can C', 50, N'Can', N'PF1', N'Can'),
  (25, N'Can D', 51, N'Can', N'PF1', N'Can'),
  (26, N'Can E', 52, N'Can', N'PF1', N'Can'),
  (27, N'Can H', 53, N'Can', N'PF1', N'Can'),
  (28, N'Can J', 54, N'Can', N'PF1', N'Can'),
  (29, N'Cup8', 55, N'Cup', N'PF1', N'Cup'),
  (30, N'Pouch PF1', 69, N'Pouch', N'PF1', N'Pouch'),
  (31, N'Auto C', 79, N'Pouch', N'PF1', N'Pouch'),
  (32, N'Auto D', 80, N'Pouch', N'PF1', N'Pouch'),
  (33, N'Auto A', 82, N'Pouch', N'PF2', N'Pouch'),
  (34, N'Auto B', 83, N'Pouch', N'PF1', N'Pouch'),
  (35, N'Auto E', 84, N'Pouch', N'PF2', N'Pouch'),
  (36, N'Pouch VS', 85, N'Pouch', N'PF1', N'Pouch'),
  (37, N'Auto F', 96, N'Pouch', N'PF2', N'Pouch'),
  (38, N'FD', 97, N'Freeze Dry', N'PF2', N'Pouch'),
  (39, N'Cup 14', 98, N'Cup', N'PF1', N'Cup'),
  (40, N'Pouch Spout 2', 99, N'Pouch', N'PF1', N'Spout'),
  (41, N'Pouch Spout 3', 100, N'Pouch', N'PF1', N'Spout'),
  (42, N'Big Spout', 103, N'Pouch', N'PF2', N'Spout'),
  (43, N'Auto B+C', 106, N'Pouch', N'PF1', N'Pouch'),
  (44, N'Auto C+D', 108, N'Pouch', N'PF1', N'Pouch'),
  (45, N'Pouch Jerky', 109, N'Pouch', N'PF2', N'Pouch'),
  (46, N'Dollop', 111, N'Pouch', N'PF2', N'Pouch');
UPDATE #want SET k = LOWER(REPLACE(name, N' ', N''));
-- the lines now in the sheet (one row per line; a name typed with other spaces / case is the same line)
SELECT r.row_id, LOWER(REPLACE(n.value_text, N' ', N'')) AS k, p.cell_id AS plant_cell, p.value_text AS plant
INTO #cur
FROM Rows r JOIN Cells n ON n.row_id = r.row_id AND n.column_id = @cName
LEFT JOIN Cells p ON p.row_id = r.row_id AND p.column_id = @cPlant
WHERE r.sheet_id = @s AND r.is_deleted = 0 AND ISNULL(n.value_text, N'') <> N'';
-- 1. plant differs (or is empty)
SELECT c.row_id, c.plant_cell, c.plant AS old_plant, w.plant AS new_plant INTO #chg
FROM #want w JOIN #cur c ON c.k = w.k WHERE ISNULL(c.plant, N'') <> w.plant;
UPDATE c SET value_text = x.new_plant, updated_by = @u, updated_at = SYSUTCDATETIME() FROM Cells c JOIN #chg x ON x.plant_cell = c.cell_id;
INSERT INTO Cells (cell_id, row_id, column_id, value_text, updated_by) SELECT NEWID(), x.row_id, @cPlant, x.new_plant, @u FROM #chg x WHERE x.plant_cell IS NULL;
INSERT INTO CellHistory (cell_id, sheet_id, row_id, column_id, old_value, new_value, change_source, changed_by, version_number)
SELECT c.cell_id, @s, x.row_id, @cPlant, CASE WHEN x.old_plant IS NULL THEN NULL ELSE N'"' + x.old_plant + N'"' END, N'"' + x.new_plant + N'"', N'import', @u,
       ISNULL((SELECT MAX(h.version_number) FROM CellHistory h WHERE h.cell_id = c.cell_id), 0) + 1
FROM #chg x JOIN Cells c ON c.row_id = x.row_id AND c.column_id = @cPlant;
DECLARE @n1 INT = (SELECT COUNT(*) FROM #chg);
-- 2. lines that are not in the sheet yet
SELECT w.*, NEWID() AS row_id INTO #add FROM #want w WHERE NOT EXISTS (SELECT 1 FROM #cur c WHERE c.k = w.k);
DECLARE @n2 INT = (SELECT COUNT(*) FROM #add);
IF @n2 > 0 BEGIN
  DECLARE @ro INT = ISNULL((SELECT MAX(row_order) FROM Rows WHERE sheet_id = @s), -1);
  INSERT INTO Rows (row_id, sheet_id, row_order, created_by, updated_by) SELECT row_id, @s, @ro + ROW_NUMBER() OVER (ORDER BY ord), @u, @u FROM #add;
  SELECT NEWID() AS cell_id, a.row_id, v.column_id, v.t, v.i INTO #nc
  FROM #add a CROSS APPLY (VALUES (@cName, a.name, CAST(NULL AS BIGINT)), (@cId, CAST(NULL AS NVARCHAR(100)), CAST(a.line_id AS BIGINT)), (@cType, a.typ, CAST(NULL AS BIGINT)), (@cPlant, a.plant, CAST(NULL AS BIGINT)), (@cPkg, a.pkg, CAST(NULL AS BIGINT))) v(column_id, t, i)
  WHERE v.column_id IS NOT NULL;
  INSERT INTO Cells (cell_id, row_id, column_id, value_text, value_int, updated_by) SELECT cell_id, row_id, column_id, t, i, @u FROM #nc;
  INSERT INTO CellHistory (cell_id, sheet_id, row_id, column_id, old_value, new_value, change_source, changed_by, version_number)
  SELECT cell_id, @s, row_id, column_id, NULL, CASE WHEN t IS NOT NULL THEN N'"' + t + N'"' ELSE CAST(i AS NVARCHAR(20)) END, N'create', @u, 1 FROM #nc;
END;
SELECT N'inserted: ' + CAST(@n1 AS NVARCHAR(10)) + N' plants set, ' + CAST(@n2 AS NVARCHAR(10)) + N' lines added' AS result;
