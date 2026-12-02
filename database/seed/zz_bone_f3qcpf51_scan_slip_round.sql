-- DocHUB seed: Bone log F3QCPF51 — the รอบอบ column takes the TIME of the slip's "วันที่/เวลา ที่เตรียมเสร็จ" ("2026-12-02 13:08" → 13:08) when the QR is scanned.
-- DelayHUB's GET /api/export/mapping/:id sends it as rmit_date (the latest "เตรียมเสร็จ" of the mapping); DocHUB keeps the time (field "rmit_time").
-- Adds one entry to the scan format that zz_bone_f3qcpf51_scan_slip.sql set (the rest of the settings is not touched). Idempotent.
-- Until DelayHUB sends rmit_date, รอบอบ stays empty after a scan.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @sid UNIQUEIDENTIFIER;
DECLARE cs CURSOR LOCAL FAST_FORWARD FOR
  SELECT l.sheet_id FROM Sheets l JOIN Files f ON f.file_id = l.file_id AND f.is_deleted = 0
  WHERE l.is_deleted = 0 AND l.sheet_name = N'หลังคัดมือ' AND ISJSON(l.settings_json) = 1
    AND l.settings_json LIKE N'%"source":"delayhub_mapping"%' AND l.settings_json NOT LIKE N'%"field":"rmit_time"%'
    AND (SELECT COUNT(*) FROM Columns x WHERE x.sheet_id = l.sheet_id AND x.is_deleted = 0 AND x.column_name IN (N'วันที่', N'กะ', N'เวลา', N'Code', N'Batch', N'รอบอบ')) = 6;
OPEN cs; FETCH NEXT FROM cs INTO @sid;
WHILE @@FETCH_STATUS = 0
BEGIN
  DECLARE @bat NVARCHAR(36), @round NVARCHAR(36);
  SELECT @bat   = MAX(CASE WHEN column_name = N'Batch' THEN LOWER(CONVERT(NVARCHAR(36), column_id)) END),
         @round = MAX(CASE WHEN column_name = N'รอบอบ' THEN LOWER(CONVERT(NVARCHAR(36), column_id)) END)
  FROM Columns WHERE sheet_id = @sid AND is_deleted = 0;
  -- the fill list of the format ends with the Batch entry: …{"field":"batch","toColumnId":"<Batch>"}],"onMiss":"reject"}
  UPDATE Sheets SET settings_json = REPLACE(settings_json,
      N'{"field":"batch","toColumnId":"' + @bat + N'"}],"onMiss"',
      N'{"field":"batch","toColumnId":"' + @bat + N'"},{"field":"rmit_time","toColumnId":"' + @round + N'"}],"onMiss"'), updated_at = SYSUTCDATETIME()
  WHERE sheet_id = @sid;
  FETCH NEXT FROM cs INTO @sid;
END
CLOSE cs; DEALLOCATE cs;
SELECT N'done' AS result;
