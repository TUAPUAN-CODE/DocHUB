-- DocHUB seed: IR LINE PF1/PF2 2026 months 1–11 — the NRFT rows now come from the owner's Power BI report RFT_Report_ITC-SK_11
-- (owner's request 2026-12-15). Hides (soft delete, restorable from ถังขยะ) every NRFT = Y row of these files that is still shown,
-- then adds the 2807 NRFT rows of Power BI whose date is in 2026-01..11 (PD by วันผลิต, WH by วันที่ออกรายงาน, as Power BI counts).
-- Rows with NRFT = N are kept. Generated, do not edit by hand. Waits until the monthly files exist ("no user yet" is retried).
-- Step 0 of 8: hides the Excel NRFT = Y rows (once). Steps 1..8 add the Power BI rows (400 a seed, so each stays far under the request timeout).
SET NOCOUNT ON;
DECLARE @u UNIQUEIDENTIFIER = (SELECT TOP 1 u.user_id FROM Users u JOIN UserRoles r ON r.user_id = u.user_id WHERE u.is_active = 1 AND r.role_id IN (3, 4) ORDER BY r.role_id, u.created_at);
IF @u IS NULL BEGIN SELECT N'skipped (no user yet)' AS result; RETURN; END;
CREATE TABLE #f (f NVARCHAR(200) COLLATE DATABASE_DEFAULT PRIMARY KEY);
INSERT INTO #f (f) VALUES (N'IR LINE PF1 2026-01'), (N'IR LINE PF1 2026-02'), (N'IR LINE PF1 2026-03'), (N'IR LINE PF1 2026-04'), (N'IR LINE PF1 2026-05'), (N'IR LINE PF1 2026-06'), (N'IR LINE PF1 2026-07'), (N'IR LINE PF1 2026-08'), (N'IR LINE PF1 2026-09'), (N'IR LINE PF1 2026-10'), (N'IR LINE PF1 2026-11'), (N'IR LINE PF2 2026-01'), (N'IR LINE PF2 2026-02'), (N'IR LINE PF2 2026-03'), (N'IR LINE PF2 2026-04'), (N'IR LINE PF2 2026-05'), (N'IR LINE PF2 2026-06'), (N'IR LINE PF2 2026-07'), (N'IR LINE PF2 2026-08'), (N'IR LINE PF2 2026-09'), (N'IR LINE PF2 2026-10'), (N'IR LINE PF2 2026-11');
DECLARE @nf INT = (SELECT COUNT(DISTINCT f.file_name) FROM Files f JOIN #f x ON x.f = f.file_name WHERE f.is_deleted = 0);
IF @nf < 22 BEGIN SELECT N'skipped (no user yet): monthly files not seeded yet' AS result; RETURN; END;
SELECT sh.sheet_id INTO #sh FROM Sheets sh JOIN Files f ON f.file_id = sh.file_id AND f.is_deleted = 0 JOIN #f x ON x.f = f.file_name WHERE sh.is_deleted = 0;
SELECT col.column_id INTO #nc FROM Columns col JOIN #sh s ON s.sheet_id = col.sheet_id WHERE col.column_name IN (N'NRFT?', N'NRFT ?');
-- sheet -> its rows (IX_Rows_Sheet) -> the NRFT cell of each row (clustered row_id, column_id): seeks only, never a scan of Cells
SELECT DISTINCT r.row_id INTO #hide
FROM #sh s JOIN Rows r ON r.sheet_id = s.sheet_id AND r.is_deleted = 0 JOIN Cells c ON c.row_id = r.row_id JOIN #nc n ON n.column_id = c.column_id
WHERE UPPER(LTRIM(RTRIM(c.value_text))) = N'Y'
OPTION (FORCE ORDER, LOOP JOIN);
UPDATE r SET is_deleted = 1, deleted_at = SYSUTCDATETIME(), deleted_by = @u, updated_by = @u, updated_at = SYSUTCDATETIME()
FROM Rows r JOIN #hide h ON h.row_id = r.row_id WHERE r.is_deleted = 0;
DECLARE @nh INT = @@ROWCOUNT;
DROP TABLE #hide; DROP TABLE #nc; DROP TABLE #sh; DROP TABLE #f;
SELECT N'hid ' + CONVERT(NVARCHAR(20), @nh) + N' Excel NRFT rows' AS result;

