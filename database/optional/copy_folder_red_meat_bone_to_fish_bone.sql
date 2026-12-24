-- คัดลอกโฟลเดอร์ "Red Meat Bone" ทั้งโฟลเดอร์ (โฟลเดอร์ย่อย · ไฟล์ · ชีต · คอลัมน์ · แถว · ข้อมูลในเซลล์ · แดชบอร์ด · วิดเจ็ต · สิทธิ์เข้าถึง)
-- เป็นโฟลเดอร์ใหม่ชื่อ "Fish Bone" — ของเดิมไม่ถูกแก้ · ข้อความ "Red Meat Bone" ในชื่อโฟลเดอร์ / ไฟล์ / ชีต / แดชบอร์ด / ชื่อวิดเจ็ต เปลี่ยนเป็น "Fish Bone"
--
-- ไม่อยู่ใน database/ จึง "ไม่ถูกรันอัตโนมัติ" — เปิดใน SSMS แล้วรันเองบนฐาน DocHUB
--   1) รันครั้งแรกโดย @apply = 0  → เป็นการทดลอง: นับจำนวนที่จะคัดลอก แล้ว ROLLBACK (ไม่เขียนอะไรลงฐาน)
--   2) ตรวจตัวเลข แล้วเปลี่ยน @apply = 1 รันอีกครั้งเพื่อ COMMIT จริง
-- ไม่คัดลอก: ประวัติการแก้เซลล์ (CellHistory) · Rev ที่ออกไว้ (SheetRevisions) · ลิงก์แชร์ (ShareLinks) · Favorites — โฟลเดอร์ใหม่เริ่มประวัติใหม่
-- รูปในแดชบอร์ด / เซลล์ใช้ไฟล์เดิมใน UPLOAD_DIR ร่วมกัน (ไม่ต้องคัดลอกรูป)
-- ผู้สร้าง (created_by) คงเป็นคนเดิมของต้นฉบับ · รันซ้ำไม่ได้ถ้ามีโฟลเดอร์ Fish Bone อยู่แล้ว (หยุดพร้อมข้อความ ไม่สร้างซ้อน)
SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @apply     BIT           = 0;                 -- 0 = ทดลอง (ROLLBACK) · 1 = บันทึกจริง
DECLARE @srcName   NVARCHAR(300) = N'Red Meat Bone';
DECLARE @dstName   NVARCHAR(300) = N'Fish Bone';

-- ---------- ตรวจต้นทาง / ปลายทาง ----------
DECLARE @srcTop UNIQUEIDENTIFIER;
IF (SELECT COUNT(*) FROM Folders WHERE is_deleted = 0 AND folder_name = @srcName) <> 1
BEGIN
    SELECT N'หยุด: ต้องมีโฟลเดอร์ชื่อ "' + @srcName + N'" ที่ยังไม่ถูกลบ 1 โฟลเดอร์พอดี' AS result,
           (SELECT COUNT(*) FROM Folders WHERE is_deleted = 0 AND folder_name = @srcName) AS found;
    RETURN;
END;
SET @srcTop = (SELECT folder_id FROM Folders WHERE is_deleted = 0 AND folder_name = @srcName);
IF EXISTS (SELECT 1 FROM Folders WHERE is_deleted = 0 AND folder_name = @dstName
           AND ISNULL(parent_id, '00000000-0000-0000-0000-000000000000') = ISNULL((SELECT parent_id FROM Folders WHERE folder_id = @srcTop), '00000000-0000-0000-0000-000000000000'))
BEGIN SELECT N'หยุด: มีโฟลเดอร์ "' + @dstName + N'" อยู่แล้ว' AS result; RETURN; END;

-- ---------- ตารางจับคู่ id เดิม → id ใหม่ ----------
CREATE TABLE #fmap  (old_id UNIQUEIDENTIFIER PRIMARY KEY, new_id UNIQUEIDENTIFIER NOT NULL DEFAULT NEWID());
CREATE TABLE #fimap (old_id UNIQUEIDENTIFIER PRIMARY KEY, new_id UNIQUEIDENTIFIER NOT NULL DEFAULT NEWID());
CREATE TABLE #smap  (old_id UNIQUEIDENTIFIER PRIMARY KEY, new_id UNIQUEIDENTIFIER NOT NULL DEFAULT NEWID());
CREATE TABLE #cmap  (old_id UNIQUEIDENTIFIER PRIMARY KEY, new_id UNIQUEIDENTIFIER NOT NULL DEFAULT NEWID());
CREATE TABLE #rmap  (old_id UNIQUEIDENTIFIER PRIMARY KEY, new_id UNIQUEIDENTIFIER NOT NULL DEFAULT NEWID());
CREATE TABLE #dmap  (old_id UNIQUEIDENTIFIER PRIMARY KEY, new_id UNIQUEIDENTIFIER NOT NULL DEFAULT NEWID());
CREATE TABLE #wmap  (old_id UNIQUEIDENTIFIER PRIMARY KEY, new_id UNIQUEIDENTIFIER NOT NULL DEFAULT NEWID());

;WITH t AS (
    SELECT folder_id FROM Folders WHERE folder_id = @srcTop
    UNION ALL
    SELECT f.folder_id FROM Folders f JOIN t ON f.parent_id = t.folder_id WHERE f.is_deleted = 0
)
INSERT INTO #fmap (old_id) SELECT folder_id FROM t;
INSERT INTO #fimap (old_id) SELECT file_id   FROM Files  WHERE is_deleted = 0 AND folder_id IN (SELECT old_id FROM #fmap);
INSERT INTO #smap  (old_id) SELECT sheet_id  FROM Sheets WHERE is_deleted = 0 AND file_id   IN (SELECT old_id FROM #fimap);
INSERT INTO #cmap  (old_id) SELECT column_id FROM Columns WHERE is_deleted = 0 AND sheet_id IN (SELECT old_id FROM #smap);
INSERT INTO #rmap  (old_id) SELECT row_id    FROM Rows    WHERE is_deleted = 0 AND sheet_id IN (SELECT old_id FROM #smap);
INSERT INTO #dmap  (old_id) SELECT dashboard_id FROM Dashboards WHERE file_id IN (SELECT old_id FROM #fimap);
INSERT INTO #wmap  (old_id) SELECT widget_id FROM DashboardWidgets WHERE dashboard_id IN (SELECT old_id FROM #dmap);

-- ---------- คัดลอก: คอลัมน์ทั้งหมดของตาราง (รวมคอลัมน์ที่เพิ่มทีหลังจาก migration) ยกเว้น identity / computed ----------
-- spec: ตาราง · FROM ... (ต้นฉบับชื่อ alias s) · {คอลัมน์ → นิพจน์แทนค่า} เป็น JSON
DECLARE @spec TABLE (n INT IDENTITY, tbl SYSNAME, from_sql NVARCHAR(MAX), subs NVARCHAR(MAX));
INSERT INTO @spec (tbl, from_sql, subs) VALUES
 (N'Folders',
  N'#fmap m JOIN Folders s ON s.folder_id = m.old_id LEFT JOIN #fmap pm ON pm.old_id = s.parent_id',
  N'{"folder_id":"m.new_id","parent_id":"CASE WHEN m.old_id = @srcTop THEN s.parent_id ELSE pm.new_id END","folder_name":"REPLACE(s.folder_name, @srcName, @dstName)"}'),
 (N'Files',
  N'#fimap m JOIN Files s ON s.file_id = m.old_id JOIN #fmap f ON f.old_id = s.folder_id',
  N'{"file_id":"m.new_id","folder_id":"f.new_id","file_name":"REPLACE(s.file_name, @srcName, @dstName)"}'),
 (N'Sheets',
  N'#smap m JOIN Sheets s ON s.sheet_id = m.old_id JOIN #fimap f ON f.old_id = s.file_id',
  N'{"sheet_id":"m.new_id","file_id":"f.new_id","sheet_name":"REPLACE(s.sheet_name, @srcName, @dstName)"}'),
 (N'Columns',
  N'#cmap m JOIN Columns s ON s.column_id = m.old_id JOIN #smap sm ON sm.old_id = s.sheet_id',
  N'{"column_id":"m.new_id","sheet_id":"sm.new_id"}'),
 (N'Rows',
  N'#rmap m JOIN Rows s ON s.row_id = m.old_id JOIN #smap sm ON sm.old_id = s.sheet_id',
  N'{"row_id":"m.new_id","sheet_id":"sm.new_id"}'),
 (N'Cells',
  N'Cells s JOIN #rmap r ON r.old_id = s.row_id JOIN #cmap c ON c.old_id = s.column_id',
  N'{"cell_id":"NEWID()","row_id":"r.new_id","column_id":"c.new_id"}'),
 (N'Dashboards',
  N'#dmap m JOIN Dashboards s ON s.dashboard_id = m.old_id JOIN #fimap f ON f.old_id = s.file_id',
  N'{"dashboard_id":"m.new_id","file_id":"f.new_id","dashboard_name":"REPLACE(s.dashboard_name, @srcName, @dstName)"}'),
 (N'DashboardWidgets',
  N'#wmap m JOIN DashboardWidgets s ON s.widget_id = m.old_id JOIN #dmap d ON d.old_id = s.dashboard_id',
  N'{"widget_id":"m.new_id","dashboard_id":"d.new_id","title":"REPLACE(s.title, @srcName, @dstName)"}'),
 -- สิทธิ์เข้าถึง: คนเดียวกับที่เห็นต้นฉบับ เห็นโฟลเดอร์ใหม่ด้วย
 (N'FolderAccess',    N'FolderAccess s JOIN #fmap m ON m.old_id = s.folder_id',    N'{"folder_id":"m.new_id"}'),
 (N'FolderTagAccess', N'FolderTagAccess s JOIN #fmap m ON m.old_id = s.folder_id', N'{"folder_id":"m.new_id"}'),
 (N'FileAccess',      N'FileAccess s JOIN #fimap m ON m.old_id = s.file_id',       N'{"file_id":"m.new_id"}'),
 (N'FileTagAccess',   N'FileTagAccess s JOIN #fimap m ON m.old_id = s.file_id',    N'{"file_id":"m.new_id"}');

BEGIN TRANSACTION;

DECLARE @n INT = 1, @max INT = (SELECT MAX(n) FROM @spec), @tbl SYSNAME, @from NVARCHAR(MAX), @subs NVARCHAR(MAX), @sql NVARCHAR(MAX);
DECLARE @report TABLE (tbl SYSNAME, copied INT);
WHILE @n <= @max
BEGIN
    SELECT @tbl = tbl, @from = from_sql, @subs = subs FROM @spec WHERE n = @n;
    IF OBJECT_ID(N'dbo.' + @tbl, N'U') IS NOT NULL
    BEGIN
        SELECT @sql = N'INSERT INTO dbo.' + QUOTENAME(@tbl) + N' (' + STRING_AGG(QUOTENAME(c.name), N', ') WITHIN GROUP (ORDER BY c.column_id) + N') SELECT '
                    + STRING_AGG(ISNULL(j.[value], N's.' + QUOTENAME(c.name)), N', ') WITHIN GROUP (ORDER BY c.column_id)
                    + N' FROM ' + @from
        FROM sys.columns c
        LEFT JOIN OPENJSON(@subs) j ON j.[key] COLLATE DATABASE_DEFAULT = c.name COLLATE DATABASE_DEFAULT
        WHERE c.object_id = OBJECT_ID(N'dbo.' + @tbl) AND c.is_identity = 0 AND c.is_computed = 0 AND TYPE_NAME(c.user_type_id) <> N'timestamp';
        EXEC sp_executesql @sql, N'@srcTop UNIQUEIDENTIFIER, @srcName NVARCHAR(300), @dstName NVARCHAR(300)', @srcTop, @srcName, @dstName;
        INSERT INTO @report VALUES (@tbl, @@ROWCOUNT);
    END;
    SET @n += 1;
END;

-- ---------- id ที่ฝังอยู่ในข้อความ JSON (ตั้งค่าชีต / ตั้งค่าคอลัมน์ / วิดเจ็ตกราฟ-ตัวกรอง-ตาราง) → ชี้ไปที่ของใหม่ ----------
-- เฉพาะแถวที่เพิ่งสร้าง · ชีต / คอลัมน์ / แดชบอร์ดที่อยู่นอกโฟลเดอร์นี้ยังชี้ของเดิม (ตั้งใจ: เช่น lookup ไปชีต Master กลาง)
DECLARE @targets TABLE (tbl SYSNAME, pk SYSNAME, newmap SYSNAME);
INSERT INTO @targets VALUES (N'Files', N'file_id', N'#fimap'), (N'Sheets', N'sheet_id', N'#smap'), (N'Columns', N'column_id', N'#cmap'),
                            (N'Dashboards', N'dashboard_id', N'#dmap'), (N'DashboardWidgets', N'widget_id', N'#wmap');
DECLARE @ids TABLE (old_id UNIQUEIDENTIFIER, new_id UNIQUEIDENTIFIER);
INSERT INTO @ids SELECT old_id, new_id FROM #fmap UNION ALL SELECT old_id, new_id FROM #fimap UNION ALL SELECT old_id, new_id FROM #smap
                 UNION ALL SELECT old_id, new_id FROM #cmap UNION ALL SELECT old_id, new_id FROM #dmap UNION ALL SELECT old_id, new_id FROM #wmap;

DECLARE @setlist TABLE (n INT IDENTITY, tbl SYSNAME, pk SYSNAME, newmap SYSNAME, col SYSNAME);
INSERT INTO @setlist (tbl, pk, newmap, col)
SELECT t.tbl, t.pk, t.newmap, c.name
FROM @targets t JOIN sys.columns c ON c.object_id = OBJECT_ID(N'dbo.' + t.tbl)
WHERE TYPE_NAME(c.user_type_id) IN (N'nvarchar', N'varchar') AND (c.max_length = -1 OR c.max_length >= 1000)
  AND c.name NOT IN (N'description');

DECLARE @o UNIQUEIDENTIFIER, @nw UNIQUEIDENTIFIER, @k INT, @kmax INT = (SELECT MAX(n) FROM @setlist), @col SYSNAME, @pk SYSNAME, @nm SYSNAME, @t SYSNAME, @oldTxt NVARCHAR(36), @newTxt NVARCHAR(36);
DECLARE idcur CURSOR LOCAL FAST_FORWARD FOR SELECT old_id, new_id FROM @ids;
OPEN idcur; FETCH NEXT FROM idcur INTO @o, @nw;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @oldTxt = CONVERT(NVARCHAR(36), @o); SET @newTxt = LOWER(CONVERT(NVARCHAR(36), @nw)); -- ตัวพิมพ์เล็ก: หน้าเว็บเทียบ id เป็นข้อความ (ตัวใหญ่ = ตัวกรองขึ้น "ยังไม่ได้ตั้งค่า")
    SET @k = 1;
    WHILE @k <= @kmax
    BEGIN
        SELECT @t = tbl, @pk = pk, @nm = newmap, @col = col FROM @setlist WHERE n = @k;
        SET @sql = N'UPDATE x SET ' + QUOTENAME(@col) + N' = REPLACE(x.' + QUOTENAME(@col) + N', @oldTxt, @newTxt) FROM dbo.' + QUOTENAME(@t)
                 + N' x JOIN ' + @nm + N' nm ON nm.new_id = x.' + QUOTENAME(@pk) + N' WHERE x.' + QUOTENAME(@col) + N' LIKE N''%'' + @oldTxt + N''%''';
        EXEC sp_executesql @sql, N'@oldTxt NVARCHAR(36), @newTxt NVARCHAR(36)', @oldTxt, @newTxt;
        SET @k += 1;
    END;
    FETCH NEXT FROM idcur INTO @o, @nw;
END;
CLOSE idcur; DEALLOCATE idcur;

-- ---------- สรุป ----------
SELECT tbl AS [ตาราง], copied AS [คัดลอกแล้ว] FROM @report;
SELECT f.folder_name AS [โฟลเดอร์ใหม่], f.folder_id FROM Folders f JOIN #fmap m ON m.new_id = f.folder_id WHERE m.old_id = @srcTop;

IF @apply = 1
BEGIN
    COMMIT TRANSACTION;
    SELECT N'COMMIT แล้ว — เปิดโฟลเดอร์ "' + @dstName + N'" ในหน้าเว็บ (รีเฟรชหน้า)' AS result;
END
ELSE
BEGIN
    ROLLBACK TRANSACTION;
    SELECT N'ทดลองเท่านั้น (ROLLBACK แล้ว ไม่มีอะไรถูกเขียน) — ตรวจตัวเลขด้านบน แล้วตั้ง @apply = 1 เพื่อบันทึกจริง' AS result;
END;

DROP TABLE #fmap, #fimap, #smap, #cmap, #rmap, #dmap, #wmap;
