-- DocHUB seed: Defect Rate Cup2 — the three % columns (%LNW, %Over NW, %Defect rate) hold the ratio like the Excel (LNW / PD, 0.01445) and are shown as a percentage
-- (1.445%): validation.percent = true, decimals 5 (3 digits of the %). The first version of the file stored the number ×100 (1.445) and showed it without a % sign:
-- its formulas lose the "* 100" and existing values are divided by 100 once (only while the column is not marked percent yet). Idempotent.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @sid UNIQUEIDENTIFIER = (SELECT TOP 1 s.sheet_id FROM Sheets s JOIN Files f ON f.file_id = s.file_id AND f.is_deleted = 0 WHERE s.is_deleted = 0
  AND (s.sheet_id = '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202' OR (f.file_name = N'Defect Rate (LNW, OVF) Cup2' AND s.sheet_name = N'Cup2')) ORDER BY CASE WHEN s.sheet_id = '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202' THEN 0 ELSE 1 END);
IF @sid IS NULL BEGIN SELECT N'skipped (no user yet: file not there)' AS result; RETURN; END;

DECLARE @pd NVARCHAR(36) = LOWER(CAST((SELECT TOP 1 column_id FROM Columns WHERE sheet_id = @sid AND is_deleted = 0 AND column_name = N'PD Quantity') AS NVARCHAR(36)));
DECLARE @lnw NVARCHAR(36) = LOWER(CAST((SELECT TOP 1 column_id FROM Columns WHERE sheet_id = @sid AND is_deleted = 0 AND column_name = N'LNW') AS NVARCHAR(36)));
DECLARE @ovf NVARCHAR(36) = LOWER(CAST((SELECT TOP 1 column_id FROM Columns WHERE sheet_id = @sid AND is_deleted = 0 AND column_name = N'OVF') AS NVARCHAR(36)));
DECLARE @tot NVARCHAR(36) = LOWER(CAST((SELECT TOP 1 column_id FROM Columns WHERE sheet_id = @sid AND is_deleted = 0 AND column_name = N'Total Defect') AS NVARCHAR(36)));
IF @pd IS NULL OR @lnw IS NULL OR @ovf IS NULL OR @tot IS NULL BEGIN SELECT N'skipped (columns changed: left alone)' AS result; RETURN; END;

-- values entered with the first version (×100) → ratio, once
UPDATE ce SET value_float = ce.value_float / 100.0
FROM Cells ce JOIN Columns c ON c.column_id = ce.column_id
WHERE c.sheet_id = @sid AND c.is_deleted = 0 AND c.column_name IN (N'%LNW', N'%Over NW', N'%Defect rate')
  AND ce.value_float IS NOT NULL AND (c.validation_rule IS NULL OR ISJSON(c.validation_rule) = 0 OR JSON_VALUE(c.validation_rule, '$.percent') IS NULL);

UPDATE Columns SET validation_rule = N'{"percent":true,"decimals":5,"formula":{"expr":"COALESCE([#' + @lnw + N'], 0) / [#' + @pd + N']"}}', updated_at = SYSUTCDATETIME()
WHERE sheet_id = @sid AND is_deleted = 0 AND column_name = N'%LNW';
UPDATE Columns SET validation_rule = N'{"percent":true,"decimals":5,"formula":{"expr":"COALESCE([#' + @ovf + N'], 0) / [#' + @pd + N']"}}', updated_at = SYSUTCDATETIME()
WHERE sheet_id = @sid AND is_deleted = 0 AND column_name = N'%Over NW';
UPDATE Columns SET validation_rule = N'{"percent":true,"decimals":5,"formula":{"expr":"[#' + @tot + N'] / [#' + @pd + N']"}}', updated_at = SYSUTCDATETIME()
WHERE sheet_id = @sid AND is_deleted = 0 AND column_name = N'%Defect rate';
SELECT N'done' AS result;
