-- DocHUB seed: Defect Rate (LNW, OVF) — one FILE per cup inside the folder "Defect Rate (LNW, OVF)".
--  zz_defect_rate_cups_sheets.sql had put sheets Cup3 and Cup9 into the Cup2 file; the users want three files side by side in the folder:
--    "Defect Rate (LNW, OVF) Cup2" · "Defect Rate (LNW, OVF) Cup3" · "Defect Rate (LNW, OVF) Cup9"   (each with its own data-entry sheet).
--  The Cup3 / Cup9 sheets are MOVED (same sheet ids, so rows already typed stay) into new files; the Cup2 file gets its "… Cup2" name back
--  (only while it still has the name "Defect Rate (LNW, OVF)" given by the previous seed — a name the users chose is left alone).
--  File access (users + tags) of the Cup2 file is copied to the new files. Idempotent; skipped until the Cup2 sheet exists.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @fid UNIQUEIDENTIFIER = (SELECT TOP 1 f.file_id FROM Files f JOIN Sheets s ON s.file_id = f.file_id AND s.is_deleted = 0 WHERE f.is_deleted = 0
  AND (s.sheet_id = '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202' OR (f.file_name IN (N'Defect Rate (LNW, OVF) Cup2', N'Defect Rate (LNW, OVF)') AND s.sheet_name = N'Cup2'))
  ORDER BY CASE WHEN s.sheet_id = '5d0c6f0e-2c7a-4b7e-9f3a-c2a0d3e1b202' THEN 0 ELSE 1 END);
IF @fid IS NULL BEGIN SELECT N'skipped (no user yet: file not there)' AS result; RETURN; END;
DECLARE @folder UNIQUEIDENTIFIER = (SELECT folder_id FROM Files WHERE file_id = @fid);

UPDATE Files SET file_name = N'Defect Rate (LNW, OVF) Cup2', description = N'บันทึก Defect Rate (LNW, OVF) ของ Cup 2 — กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง (สูตรเดียวกับไฟล์ Excel ของ QC) · Dashboard: Application → Defect Rate (LNW, OVF)', updated_at = SYSUTCDATETIME()
WHERE file_id = @fid AND file_name = N'Defect Rate (LNW, OVF)';

DECLARE @cups TABLE (cup NVARCHAR(10), file_id UNIQUEIDENTIFIER, sheet_id UNIQUEIDENTIFIER);
INSERT INTO @cups VALUES (N'Cup3', '4328b8c3-1ac2-568f-9958-e0cc2a8b6685', '2cf9edfa-3a09-57a3-895b-0e5a8fd5e624'), (N'Cup9', '3e6d6487-79e1-5b17-a621-c19ed0f16bf8', '7ca98ae7-f60b-5240-8dd6-09c30c7cc86f');

DECLARE @cup NVARCHAR(10), @nf UNIQUEIDENTIFIER, @sid UNIQUEIDENTIFIER;
DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT cup, file_id, sheet_id FROM @cups;
OPEN c; FETCH NEXT FROM c INTO @cup, @nf, @sid;
WHILE @@FETCH_STATUS = 0
BEGIN
  -- only a sheet that is still inside the Cup2 file is moved; a sheet already in its own file (or deleted) is left as it is
  IF EXISTS (SELECT 1 FROM Sheets WHERE sheet_id = @sid AND file_id = @fid AND is_deleted = 0)
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM Files WHERE file_id = @nf)
    BEGIN
      INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
      SELECT @nf, N'Defect Rate (LNW, OVF) ' + @cup, folder_id,
             N'บันทึก Defect Rate (LNW, OVF) ของ ' + STUFF(@cup, 4, 0, N' ') + N' — กรอกหรือวางจาก Excel ได้ ช่อง Total Defect / PPM / %LNW / %Over NW / %Defect rate คำนวณให้เอง (สูตรเดียวกับไฟล์ Excel ของ QC) · Dashboard: Application → Defect Rate (LNW, OVF)',
             icon, color, status, created_by
      FROM Files WHERE file_id = @fid;
      INSERT INTO FileAccess (file_id, user_id, permission, granted_by, granted_at, expires_at)
        SELECT @nf, user_id, permission, granted_by, granted_at, expires_at FROM FileAccess WHERE file_id = @fid;
      IF OBJECT_ID(N'dbo.FileTagAccess', N'U') IS NOT NULL
        INSERT INTO FileTagAccess (file_id, tag_id, permission, granted_by, granted_at, expires_at)
          SELECT @nf, tag_id, permission, granted_by, granted_at, expires_at FROM FileTagAccess WHERE file_id = @fid;
    END;
    UPDATE Sheets SET file_id = @nf, sort_order = 0 WHERE sheet_id = @sid;
  END;
  FETCH NEXT FROM c INTO @cup, @nf, @sid;
END;
CLOSE c; DEALLOCATE c;
SELECT N'done' AS result;
