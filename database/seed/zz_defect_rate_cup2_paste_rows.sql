-- DocHUB seed: the file "Defect Rate (LNW, OVF) Cup2" (sheet Cup2) lets people paste whole rows copied from Excel: Sheets.settings_json.pasteAddRows = true
-- (pasting several lines below the last row, or into the blank row *, adds them as new rows; the web grid reads this setting — other files are not affected).
-- Idempotent; touches only the live sheet of that file (seeded id, or file name + sheet name).
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
-- the file is not there yet (its own seed waits for the first user): try again at the next start
IF NOT EXISTS (SELECT 1 FROM Sheets s JOIN Files f ON f.file_id = s.file_id AND f.is_deleted = 0 WHERE s.is_deleted = 0
               AND (s.sheet_id = '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202' OR (f.file_name = N'Defect Rate (LNW, OVF) Cup2' AND s.sheet_name = N'Cup2')))
BEGIN SELECT N'skipped (no user yet: file not there)' AS result; RETURN; END;
UPDATE s
SET settings_json = CASE WHEN s.settings_json IS NULL OR ISJSON(s.settings_json) = 0 THEN N'{"pasteAddRows":true}' ELSE JSON_MODIFY(s.settings_json, '$.pasteAddRows', CAST(1 AS BIT)) END,
    updated_at = SYSUTCDATETIME()
FROM Sheets s
JOIN Files f ON f.file_id = s.file_id AND f.is_deleted = 0
WHERE s.is_deleted = 0
  AND (s.sheet_id = '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202' OR (f.file_name = N'Defect Rate (LNW, OVF) Cup2' AND s.sheet_name = N'Cup2'))
  AND (s.settings_json IS NULL OR ISJSON(s.settings_json) = 0 OR JSON_VALUE(s.settings_json, '$.pasteAddRows') IS NULL);
SELECT N'done' AS result;
