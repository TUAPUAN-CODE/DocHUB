-- DocHUB seed: SAP Quantity 2026 — "Date of Manufacture" from the batch code (owner's request 2026-12-15).
-- SAP's export has day and month swapped in about 30 % of the rows (only where the day is ≤ 12). The batch code (standard SRDCS002)
-- carries the real date: char 8 = month (A B C D E F G H J K L M), char 9 = day (1–9, A–Z without I Q U Y).
-- Only a date that is exactly the swap of the batch's month / day is changed (year kept); every change is written to CellHistory.
-- Written by hand (no company data). Waits until the 11 monthly SAP files exist.
SET NOCOUNT ON;
DECLARE @u UNIQUEIDENTIFIER = (SELECT TOP 1 u.user_id FROM Users u JOIN UserRoles r ON r.user_id = u.user_id WHERE u.is_active = 1 AND r.role_id IN (3, 4) ORDER BY r.role_id, u.created_at);
IF @u IS NULL BEGIN SELECT N'skipped (no user yet)' AS result; RETURN; END;
DECLARE @nf INT = (SELECT COUNT(DISTINCT file_name) FROM Files WHERE is_deleted = 0 AND file_name LIKE N'SAP Quantity 2026-[01][0-9]');
IF @nf < 11 BEGIN SELECT N'skipped (no user yet): SAP files not seeded yet' AS result; RETURN; END;
SELECT cd.cell_id, cd.row_id, r.sheet_id, cd.column_id, cd.value_date AS d,
       CHARINDEX(SUBSTRING(UPPER(b.value_text), 8, 1), N'ABCDEFGHJKLM') AS m,
       CHARINDEX(SUBSTRING(UPPER(b.value_text), 9, 1), N'123456789ABCDEFGHJKLMNOPRSTVWXZ') AS dd
INTO #f
FROM Files f
JOIN Sheets sh ON sh.file_id = f.file_id AND sh.is_deleted = 0
JOIN Rows r ON r.sheet_id = sh.sheet_id AND r.is_deleted = 0
JOIN Columns cc ON cc.sheet_id = sh.sheet_id AND cc.column_name = N'Date of Manufacture'
JOIN Cells cd ON cd.row_id = r.row_id AND cd.column_id = cc.column_id AND cd.value_date IS NOT NULL
JOIN Columns bc ON bc.sheet_id = sh.sheet_id AND bc.column_name = N'Batch'
JOIN Cells b ON b.row_id = r.row_id AND b.column_id = bc.column_id AND LEN(b.value_text) >= 9
WHERE f.is_deleted = 0 AND f.file_name LIKE N'SAP Quantity 2026-[01][0-9]';
DELETE FROM #f WHERE m = 0 OR dd = 0 OR NOT (MONTH(d) = dd AND DAY(d) = m) OR (MONTH(d) = m AND DAY(d) = dd);
UPDATE c SET value_date = DATEFROMPARTS(YEAR(x.d), x.m, x.dd), updated_by = @u, updated_at = SYSUTCDATETIME()
FROM Cells c JOIN #f x ON x.cell_id = c.cell_id;
DECLARE @n INT = @@ROWCOUNT;
INSERT INTO CellHistory (cell_id, sheet_id, row_id, column_id, old_value, new_value, change_source, changed_by, version_number)
SELECT cell_id, sheet_id, row_id, column_id, N'"' + CONVERT(NVARCHAR(10), d, 23) + N'"', N'"' + CONVERT(NVARCHAR(10), DATEFROMPARTS(YEAR(d), m, dd), 23) + N'"', N'import', @u, 2
FROM #f;
DROP TABLE #f;
SELECT N'fixed ' + CONVERT(NVARCHAR(20), @n) + N' dates of manufacture from the batch code' AS result;
