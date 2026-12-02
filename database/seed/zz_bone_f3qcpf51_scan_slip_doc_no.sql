-- DocHUB seed: Bone log F3QCPF51 — the Code column takes the SHORT code of the production plan (slip: "แผนการผลิต : M244 (Cup 14)" → M244 = DelayHUB's
-- Production.doc_no), not the plan's long product code (Production.code). zz_bone_f3qcpf51_scan_slip.sql had already set the scan format with
-- "field":"code"; this changes that one entry to "field":"doc_no" (needs DelayHUB's GET /api/export/mapping/:id to send doc_no; until it does, Code stays empty
-- after a scan instead of showing the wrong value). Only the sheets that have that format; the rest of the settings is not touched. Idempotent.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @sid UNIQUEIDENTIFIER;
DECLARE cs CURSOR LOCAL FAST_FORWARD FOR
  SELECT l.sheet_id FROM Sheets l JOIN Files f ON f.file_id = l.file_id AND f.is_deleted = 0
  WHERE l.is_deleted = 0 AND l.sheet_name = N'หลังคัดมือ' AND ISJSON(l.settings_json) = 1
    AND l.settings_json LIKE N'%"source":"delayhub_mapping"%' AND l.settings_json LIKE N'%"field":"code"%'
    AND (SELECT COUNT(*) FROM Columns x WHERE x.sheet_id = l.sheet_id AND x.is_deleted = 0 AND x.column_name IN (N'วันที่', N'กะ', N'เวลา', N'Code', N'Batch', N'รอบอบ')) = 6;
OPEN cs; FETCH NEXT FROM cs INTO @sid;
WHILE @@FETCH_STATUS = 0
BEGIN
  DECLARE @code NVARCHAR(36);
  SELECT @code = LOWER(CONVERT(NVARCHAR(36), column_id)) FROM Columns WHERE sheet_id = @sid AND is_deleted = 0 AND column_name = N'Code';
  UPDATE Sheets SET settings_json = REPLACE(settings_json, N'"field":"code","toColumnId":"' + @code + N'"', N'"field":"doc_no","toColumnId":"' + @code + N'"'), updated_at = SYSUTCDATETIME() WHERE sheet_id = @sid;
  FETCH NEXT FROM cs INTO @sid;
END
CLOSE cs; DEALLOCATE cs;
SELECT N'done' AS result;
