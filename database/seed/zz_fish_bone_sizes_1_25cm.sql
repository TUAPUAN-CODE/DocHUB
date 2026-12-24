-- DocHUB seed: Folder "Fish Bone" › ตรวจก้างหลังคัดมือ (F3QCPF51) › sheet "หลังคัดมือ" + dashboard "Fish Bone" (owner's request 2026-12-24).
-- No.2 / No.3 are recorded in two sizes instead of three:  <1 cm → <1.25 cm · 1-2 cm → >1.25 cm · >2 cm → taken out.
--   * the counts of ">2 cm" are added to ">1.25 cm" (a bone over 2 cm is over 1.25 cm), so รวมก้าง and pcs/100kg stay as they were; the old
--     value of every changed cell is in CellHistory and the two columns are only soft-deleted with their own cells untouched
--   * รวมก้าง no longer reads the two columns; charts, tables and cards lose them, get the new names, and the cards under them move up
--   * ids inside the settings (dashboard, form layout, scan format, formulas) go to lower case: the script that made this copy wrote them in upper
--     case and the web page compares them as text, so the five filters said "ยังไม่ได้ตั้งค่า"
-- Only that folder: "Red Meat Bone" keeps its three sizes. Anything unexpected = error → rolled back, nothing changed, tried again at the next start.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @u UNIQUEIDENTIFIER = (SELECT TOP 1 u.user_id FROM Users u JOIN UserRoles ur ON ur.user_id = u.user_id JOIN Roles r ON r.role_id = ur.role_id
                               WHERE r.role_name = N'admin' AND u.is_active = 1 ORDER BY u.created_at);
IF @u IS NULL SET @u = (SELECT TOP 1 user_id FROM Users WHERE is_active = 1 ORDER BY created_at);
IF @u IS NULL BEGIN SELECT N'skipped (no user yet)' AS result; RETURN; END;

-- the folder "Fish Bone" and everything under it
DECLARE @fo TABLE (id UNIQUEIDENTIFIER PRIMARY KEY);
INSERT INTO @fo (id) SELECT folder_id FROM Folders WHERE is_deleted = 0 AND LTRIM(RTRIM(folder_name)) = N'Fish Bone';
WHILE @@ROWCOUNT > 0
  INSERT INTO @fo (id) SELECT f.folder_id FROM Folders f JOIN @fo p ON p.id = f.parent_id WHERE f.is_deleted = 0 AND f.folder_id NOT IN (SELECT id FROM @fo);

DECLARE @todo TABLE (s UNIQUEIDENTIFIER PRIMARY KEY);
INSERT INTO @todo (s)
SELECT l.sheet_id FROM Sheets l JOIN Files f ON f.file_id = l.file_id AND f.is_deleted = 0
WHERE l.is_deleted = 0 AND l.sheet_name = N'หลังคัดมือ' AND f.folder_id IN (SELECT id FROM @fo)
  AND (SELECT COUNT(*) FROM Columns c WHERE c.sheet_id = l.sheet_id AND c.is_deleted = 0 AND LTRIM(RTRIM(c.column_name)) COLLATE Latin1_General_100_BIN2 IN
       (N'No.2 ก้างข้างลำตัว <1 cm', N'No.2 ก้างข้างลำตัว 1-2 cm', N'No.2 ก้างข้างลำตัว >2 cm', N'No.3 ก้างท้อง <1 cm', N'No.3 ก้างท้อง 1-2 cm', N'No.3 ก้างท้อง >2 cm')) = 6;
IF NOT EXISTS (SELECT 1 FROM @todo) BEGIN SELECT N'skipped (no sheet in Fish Bone with the six size columns)' AS result; RETURN; END;

DECLARE @name TABLE (n INT PRIMARY KEY, old_name NVARCHAR(200), new_name NVARCHAR(200) NULL, into_n INT NULL);   -- new_name NULL = taken out, added to into_n
INSERT INTO @name (n, old_name, new_name, into_n) VALUES
  (1, N'No.2 ก้างข้างลำตัว <1 cm', N'No.2 ก้างข้างลำตัว <1.25 cm', NULL), (2, N'No.2 ก้างข้างลำตัว 1-2 cm', N'No.2 ก้างข้างลำตัว >1.25 cm', NULL), (3, N'No.2 ก้างข้างลำตัว >2 cm', NULL, 2),
  (4, N'No.3 ก้างท้อง <1 cm', N'No.3 ก้างท้อง <1.25 cm', NULL), (5, N'No.3 ก้างท้อง 1-2 cm', N'No.3 ก้างท้อง >1.25 cm', NULL), (6, N'No.3 ก้างท้อง >2 cm', NULL, 5);

DECLARE @s UNIQUEIDENTIFIER, @d UNIQUEIDENTIFIER, @i INT, @id NVARCHAR(36), @old NVARCHAR(200), @new NVARCHAR(200), @sheets INT = 0, @cells INT = 0, @cards INT = 0,
        @top FLOAT, @bottom FLOAT, @rest FLOAT, @up FLOAT;
DECLARE @col TABLE (n INT PRIMARY KEY, id UNIQUEIDENTIFIER);
DECLARE @ids TABLE (k INT IDENTITY PRIMARY KEY, id NVARCHAR(36));
DECLARE @wid TABLE (id UNIQUEIDENTIFIER PRIMARY KEY, d UNIQUEIDENTIFIER);
DECLARE @dash TABLE (d UNIQUEIDENTIFIER PRIMARY KEY);
DECLARE @gone TABLE (id UNIQUEIDENTIFIER PRIMARY KEY, d UNIQUEIDENTIFIER, y1 FLOAT, y2 FLOAT);
DECLARE @m TABLE (row_id UNIQUEIDENTIFIER, col UNIQUEIDENTIFIER, cell_id UNIQUEIDENTIFIER, is_new BIT, old_v BIGINT NULL, new_v BIGINT, PRIMARY KEY (row_id, col));

WHILE EXISTS (SELECT 1 FROM @todo)
BEGIN
  SELECT TOP 1 @s = s FROM @todo ORDER BY s;
  DELETE FROM @todo WHERE s = @s;
  DELETE FROM @col; DELETE FROM @ids; DELETE FROM @wid; DELETE FROM @dash; DELETE FROM @gone; DELETE FROM @m;
  INSERT INTO @col (n, id)
  SELECT n.n, c.column_id FROM @name n JOIN Columns c ON c.sheet_id = @s AND c.is_deleted = 0 AND LTRIM(RTRIM(c.column_name)) COLLATE Latin1_General_100_BIN2 = n.old_name COLLATE Latin1_General_100_BIN2;

  -- (1) ids inside the settings → lower case (this sheet, its columns, the widgets that read it)
  INSERT INTO @wid (id, d) SELECT widget_id, dashboard_id FROM DashboardWidgets WHERE UPPER(data_source) LIKE N'%' + UPPER(CONVERT(NVARCHAR(36), @s)) + N'%';
  INSERT INTO @dash (d) SELECT DISTINCT d FROM @wid;
  INSERT INTO @ids (id) SELECT CONVERT(NVARCHAR(36), @s) UNION ALL SELECT CONVERT(NVARCHAR(36), column_id) FROM Columns WHERE sheet_id = @s UNION ALL SELECT CONVERT(NVARCHAR(36), id) FROM @wid;
  SET @i = (SELECT MIN(k) FROM @ids);
  WHILE @i IS NOT NULL
  BEGIN
    SELECT @id = id FROM @ids WHERE k = @i;
    UPDATE Sheets SET settings_json = REPLACE(settings_json, UPPER(@id), LOWER(@id)) WHERE sheet_id = @s AND settings_json IS NOT NULL;
    UPDATE Columns SET validation_rule = REPLACE(validation_rule, UPPER(@id), LOWER(@id)) WHERE sheet_id = @s AND validation_rule LIKE N'%formula%';
    UPDATE DashboardWidgets SET data_source = REPLACE(data_source, UPPER(@id), LOWER(@id)), config = REPLACE(config, UPPER(@id), LOWER(@id)) WHERE dashboard_id IN (SELECT d FROM @dash);
    SET @i = (SELECT MIN(k) FROM @ids WHERE k > @i);
  END;

  -- (2) the counts of >2 cm → >1.25 cm, with history
  INSERT INTO @m (row_id, col, cell_id, is_new, old_v, new_v)
  SELECT x.row_id, t.id, ISNULL(b.cell_id, NEWID()), CASE WHEN b.cell_id IS NULL THEN 1 ELSE 0 END, b.value_int, ISNULL(b.value_int, 0) + x.value_int
  FROM @name n JOIN @col c ON c.n = n.n JOIN @col t ON t.n = n.into_n JOIN Cells x ON x.column_id = c.id LEFT JOIN Cells b ON b.row_id = x.row_id AND b.column_id = t.id
  WHERE n.into_n IS NOT NULL AND ISNULL(x.value_int, 0) <> 0;
  SET @cells = @cells + @@ROWCOUNT;
  UPDATE b SET value_int = m.new_v, updated_by = @u, updated_at = SYSUTCDATETIME() FROM Cells b JOIN @m m ON m.cell_id = b.cell_id WHERE m.is_new = 0;
  INSERT INTO Cells (cell_id, row_id, column_id, value_int, updated_by) SELECT cell_id, row_id, col, new_v, @u FROM @m WHERE is_new = 1;
  INSERT INTO CellHistory (cell_id, sheet_id, row_id, column_id, old_value, new_value, change_source, changed_by, version_number)
  SELECT m.cell_id, @s, m.row_id, m.col, CONVERT(NVARCHAR(40), m.old_v), CONVERT(NVARCHAR(40), m.new_v), N'edit', @u, ISNULL((SELECT MAX(h.version_number) FROM CellHistory h WHERE h.cell_id = m.cell_id), 0) + 1 FROM @m m;

  -- (3) รวมก้าง without the two columns, then the columns themselves
  SET @i = 3;
  WHILE @i IS NOT NULL
  BEGIN
    SELECT @id = LOWER(CONVERT(NVARCHAR(36), id)) FROM @col WHERE n = @i;
    UPDATE Columns SET validation_rule = REPLACE(REPLACE(REPLACE(validation_rule, N', [#' + @id + N']', N''), N',[#' + @id + N']', N''), N'[#' + @id + N'], ', N''), updated_at = SYSUTCDATETIME()
    WHERE sheet_id = @s AND is_deleted = 0 AND validation_rule LIKE N'%' + @id + N'%';
    UPDATE Sheets SET settings_json = REPLACE(settings_json, N'{"columnId":"' + @id + N'"},', N''), updated_at = SYSUTCDATETIME() WHERE sheet_id = @s AND settings_json IS NOT NULL;
    IF EXISTS (SELECT 1 FROM Columns WHERE sheet_id = @s AND is_deleted = 0 AND validation_rule LIKE N'%' + @id + N'%') THROW 50001, N'Fish Bone: a formula still uses a column that has to go', 1;
    SET @i = CASE WHEN @i = 3 THEN 6 END;
  END;
  UPDATE c SET column_name = n.new_name, updated_at = SYSUTCDATETIME() FROM Columns c JOIN @col k ON k.id = c.column_id JOIN @name n ON n.n = k.n WHERE n.new_name IS NOT NULL;
  UPDATE c SET is_deleted = 1, deleted_at = SYSUTCDATETIME(), updated_at = SYSUTCDATETIME() FROM Columns c JOIN @col k ON k.id = c.column_id JOIN @name n ON n.n = k.n WHERE n.new_name IS NULL;

  -- (4) dashboard: widgets that show only a column that is gone are removed …
  INSERT INTO @gone (id, d, y1, y2)
  SELECT w.widget_id, w.dashboard_id, w.pos_y, w.pos_y + w.height FROM DashboardWidgets w JOIN @wid x ON x.id = w.widget_id
  WHERE ISJSON(w.data_source) = 1 AND JSON_QUERY(w.data_source, '$.series') IS NOT NULL
    AND EXISTS (SELECT 1 FROM OPENJSON(w.data_source, '$.series') WITH (columnId NVARCHAR(36) '$.columnId') j JOIN @col k ON k.id = TRY_CAST(j.columnId AS UNIQUEIDENTIFIER) WHERE k.n IN (3, 6))
    AND NOT EXISTS (SELECT 1 FROM OPENJSON(w.data_source, '$.series') WITH (columnId NVARCHAR(36) '$.columnId') j WHERE j.columnId IS NULL OR NOT EXISTS (SELECT 1 FROM @col k WHERE k.n IN (3, 6) AND k.id = TRY_CAST(j.columnId AS UNIQUEIDENTIFIER)));
  SET @cards = @cards + @@ROWCOUNT;
  DELETE FROM DashboardWidgets WHERE widget_id IN (SELECT id FROM @gone);
  -- … the others only lose that series …
  UPDATE w SET data_source = JSON_MODIFY(w.data_source, '$.series', JSON_QUERY(N'[' + a.series + N']')), updated_at = SYSUTCDATETIME()
  FROM DashboardWidgets w JOIN @wid x ON x.id = w.widget_id
  CROSS APPLY (SELECT STRING_AGG(CAST(j.[value] AS NVARCHAR(MAX)), N',') WITHIN GROUP (ORDER BY CAST(j.[key] AS INT)) AS series FROM OPENJSON(w.data_source, '$.series') j
               WHERE NOT EXISTS (SELECT 1 FROM @col k WHERE k.n IN (3, 6) AND k.id = TRY_CAST(JSON_VALUE(j.[value], '$.columnId') AS UNIQUEIDENTIFIER))) a
  WHERE ISJSON(w.data_source) = 1 AND a.series IS NOT NULL
    AND EXISTS (SELECT 1 FROM OPENJSON(w.data_source, '$.series') WITH (columnId NVARCHAR(36) '$.columnId') j JOIN @col k ON k.id = TRY_CAST(j.columnId AS UNIQUEIDENTIFIER) WHERE k.n IN (3, 6));
  -- … and the names shown follow the columns
  SET @i = (SELECT MIN(n) FROM @name WHERE new_name IS NOT NULL);
  WHILE @i IS NOT NULL
  BEGIN
    SELECT @old = old_name, @new = new_name FROM @name WHERE n = @i;
    UPDATE w SET title = REPLACE(w.title COLLATE Latin1_General_100_BIN2, @old, @new), data_source = REPLACE(w.data_source COLLATE Latin1_General_100_BIN2, @old, @new), updated_at = SYSUTCDATETIME()
    FROM DashboardWidgets w JOIN @wid x ON x.id = w.widget_id;
    SET @i = (SELECT MIN(n) FROM @name WHERE new_name IS NOT NULL AND n > @i);
  END;

  -- the size at the end of the longer names has to stay readable: a card of the first width gets 26 px more when nothing stands there
  UPDATE w SET width = 176, updated_at = SYSUTCDATETIME()
  FROM DashboardWidgets w JOIN @wid x ON x.id = w.widget_id
  WHERE w.widget_type = N'kpi' AND w.width = 150 AND w.title COLLATE Latin1_General_100_BIN2 IN (N'No.2 ก้างข้างลำตัว <1.25 cm', N'No.2 ก้างข้างลำตัว >1.25 cm')
    AND NOT EXISTS (SELECT 1 FROM DashboardWidgets o WHERE o.dashboard_id = w.dashboard_id AND o.widget_id <> w.widget_id AND o.pos_y < w.pos_y + w.height AND o.pos_y + o.height > w.pos_y
                    AND o.pos_x >= w.pos_x + 150 AND o.pos_x < w.pos_x + 176);

  -- (5) the space the cards leave: what is under them moves up
  WHILE EXISTS (SELECT 1 FROM @dash)
  BEGIN
    SELECT TOP 1 @d = d FROM @dash ORDER BY d;
    DELETE FROM @dash WHERE d = @d;
    SELECT @top = MIN(y1), @bottom = MAX(y2) FROM @gone WHERE d = @d;
    IF @top IS NULL CONTINUE;
    -- lowest edge of what starts above that bottom and stays
    SELECT @rest = MAX(pos_y + height) FROM DashboardWidgets WHERE dashboard_id = @d AND pos_y < @bottom;
    SET @up = @bottom - ISNULL(@rest, @top);
    IF @up <= 0 CONTINUE;
    UPDATE DashboardWidgets SET pos_y = pos_y - @up, updated_at = SYSUTCDATETIME() WHERE dashboard_id = @d AND pos_y >= @bottom;
    UPDATE Dashboards SET layout_config = JSON_MODIFY(layout_config, '$.height', CAST(CAST(JSON_VALUE(layout_config, '$.height') AS FLOAT) - @up AS INT)), updated_at = SYSUTCDATETIME()
    WHERE dashboard_id = @d AND ISJSON(layout_config) = 1 AND JSON_VALUE(layout_config, '$.height') IS NOT NULL;
  END;
  UPDATE Files SET updated_at = SYSUTCDATETIME() WHERE file_id = (SELECT file_id FROM Sheets WHERE sheet_id = @s);
  SET @sheets = @sheets + 1;
END;
SELECT CONCAT(N'sheets: ', @sheets, N', cells moved to >1.25 cm: ', @cells, N', cards removed: ', @cards) AS result;
