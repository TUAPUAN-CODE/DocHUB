-- DocHUB seed: Bone log F3QCPF51 sheet "หลังคัดมือ" — scan the DelayHUB slip QR in the row form ("เพิ่มแถวใหม่" → scan bar):
--   "14L110000042 | NTB9KS29L5 | ntb9ks29l5 | 853237 | 250 | kg | PFCM"  (HU | Batch | Batch 2X | mapping_id | weight | unit | plant)
-- piece 2 → Batch; piece 4 = mapping_id → DelayHUB (GET /api/export/mapping/:id, DELAYHUB_URL + DELAYHUB_EXPORT_KEY in DocHUB's .env)
-- fills Code (product code) and Batch when the QR has none (what the QR carries wins).
-- Date / time / shift come from the clock at the moment of the scan (app time zone): time "13.50", shift DS 06:00–17:59 / NS 18:00–05:59;
-- a night-shift scan after midnight is dated the day the shift started (how the 13,900 rows of the Excel log were kept).
-- The other columns stay for the staff. พื้นที่ (Tomra) and ลูกค้า (ทั่วไป) are already the column defaults.
-- Every sheet of that name with these columns; only a sheet that has no scan formats yet. Idempotent.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @sid UNIQUEIDENTIFIER;
DECLARE cs CURSOR LOCAL FAST_FORWARD FOR
  SELECT l.sheet_id FROM Sheets l JOIN Files f ON f.file_id = l.file_id AND f.is_deleted = 0
  WHERE l.is_deleted = 0 AND l.sheet_name = N'หลังคัดมือ'
    AND (l.settings_json IS NULL OR ISJSON(l.settings_json) = 0 OR JSON_QUERY(l.settings_json, '$.scanProfiles') IS NULL)
    AND (SELECT COUNT(*) FROM Columns x WHERE x.sheet_id = l.sheet_id AND x.is_deleted = 0 AND x.column_name IN (N'วันที่', N'กะ', N'เวลา', N'Code', N'Batch', N'รอบอบ')) = 6;
OPEN cs; FETCH NEXT FROM cs INTO @sid;
WHILE @@FETCH_STATUS = 0
BEGIN
  DECLARE @day NVARCHAR(36), @shift NVARCHAR(36), @time NVARCHAR(36), @code NVARCHAR(36), @bat NVARCHAR(36);
  SELECT @day   = MAX(CASE WHEN column_name = N'วันที่' THEN LOWER(CONVERT(NVARCHAR(36), column_id)) END),
         @shift = MAX(CASE WHEN column_name = N'กะ' THEN LOWER(CONVERT(NVARCHAR(36), column_id)) END),
         @time  = MAX(CASE WHEN column_name = N'เวลา' THEN LOWER(CONVERT(NVARCHAR(36), column_id)) END),
         @code  = MAX(CASE WHEN column_name = N'Code' THEN LOWER(CONVERT(NVARCHAR(36), column_id)) END),
         @bat   = MAX(CASE WHEN column_name = N'Batch' THEN LOWER(CONVERT(NVARCHAR(36), column_id)) END)
  FROM Columns WHERE sheet_id = @sid AND is_deleted = 0;
  DECLARE @profiles NVARCHAR(MAX) = N'[{"id":"slip","name":"สลีป DelayHUB","delimiter":"|","match":{"fieldCount":7},"fields":[{"index":2,"columnId":"' + @bat + N'"}],"action":"create","external":{"source":"delayhub_mapping","pieceIndex":4,"fill":[{"field":"code","toColumnId":"' + @code + N'"},{"field":"batch","toColumnId":"' + @bat + N'"}],"onMiss":"reject"},"now":{"dateColumnId":"' + @day + N'","timeColumnId":"' + @time + N'","timeFormat":"HH.mm","shift":{"columnId":"' + @shift + N'","dayFrom":"06:00","nightFrom":"18:00","dayValue":"DS","nightValue":"NS"},"nightKeepsStartDate":true}}]';
  UPDATE Sheets SET settings_json = CASE WHEN settings_json IS NULL OR ISJSON(settings_json) = 0 THEN N'{"scanProfiles":' + @profiles + N'}' ELSE JSON_MODIFY(settings_json, '$.scanProfiles', JSON_QUERY(@profiles)) END, updated_at = SYSUTCDATETIME() WHERE sheet_id = @sid;
  FETCH NEXT FROM cs INTO @sid;
END
CLOSE cs; DEALLOCATE cs;
SELECT N'done' AS result;
