/*
  RFT Report ITC-SK — เคลียร์ข้อมูลเก่า (ให้ DBA รันเอง นอกกะผลิต · ไม่อยู่ใน migrations อัตโนมัติ)

  ทำอะไร: "ซ่อนแถว" (Rows.is_deleted = 1, ไม่ DROP / TRUNCATE / DELETE) ของชีตข้อมูลใต้โฟลเดอร์ RFT Report ITC-SK
          = IR QC DATA (IR LINE / IR Load / IR ปิดฉลาก), Quantity SAP, SAP Raw, ยอดผลิตรายวัน (ไฟล์เดิม)
  ไม่แตะ:  โครงสร้างไฟล์/คอลัมน์, ไฟล์ "RFT ตั้งค่า", โฟลเดอร์ "Line / PKG", โฟลเดอร์ "ยอดผลิตรายวัน F3QCPF02"
  ย้อนกลับ: แถวที่ซ่อนถูกบันทึกไว้ใน dbo.RftClearBackup (row_id, sheet_id, วันที่) → รัน ส่วน UNDO ด้านล่างได้

  วิธีใช้: 1) BACKUP DATABASE ก่อน  2) รันทั้งไฟล์ด้วย @Confirm = 0 → ดูจำนวนแถวต่อโฟลเดอร์ (ยังไม่เปลี่ยนอะไร)
           3) ตั้ง @Confirm = 1 แล้วรันอีกครั้ง  4) ตั้ง @CutoffDate เพื่อซ่อนเฉพาะแถวที่สร้างก่อนวันนั้น (NULL = ทั้งหมด)
*/
SET NOCOUNT ON;
DECLARE @Confirm bit = 0;                 -- 0 = ดูตัวอย่างเฉย ๆ, 1 = ซ่อนจริง
DECLARE @CutoffDate datetime2 = NULL;     -- เช่น '2026-12-22' = ซ่อนเฉพาะแถวที่สร้างก่อนวันนี้
DECLARE @Root nvarchar(200) = N'RFT Report ITC-SK';
DECLARE @Settings nvarchar(200) = N'RFT ตั้งค่า';

IF OBJECT_ID('dbo.RftClearBackup') IS NULL
  CREATE TABLE dbo.RftClearBackup (row_id uniqueidentifier NOT NULL PRIMARY KEY, sheet_id uniqueidentifier NOT NULL, cleared_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME());

;WITH t AS (
  SELECT folder_id, folder_name AS top_name FROM Folders WHERE folder_name = @Root AND parent_id IS NULL AND is_deleted = 0
  UNION ALL SELECT c.folder_id, t.top_name FROM Folders c JOIN t ON c.parent_id = t.folder_id WHERE c.is_deleted = 0)
SELECT s.sheet_id, f.file_name
INTO #targets
FROM Files f JOIN Sheets s ON s.file_id = f.file_id AND s.is_deleted = 0
WHERE f.is_deleted = 0 AND f.folder_id IN (SELECT folder_id FROM t) AND f.file_name <> @Settings
OPTION (MAXRECURSION 50);

SELECT LEFT(tg.file_name, 16) AS ไฟล์ขึ้นต้น, COUNT(DISTINCT tg.sheet_id) AS ชีต, COUNT(r.row_id) AS แถวที่จะซ่อน
FROM #targets tg JOIN Rows r ON r.sheet_id = tg.sheet_id AND r.is_deleted = 0 AND (@CutoffDate IS NULL OR r.created_at < @CutoffDate)
GROUP BY LEFT(tg.file_name, 16) ORDER BY 1;

IF @Confirm = 1
BEGIN
  BEGIN TRAN;
  INSERT INTO dbo.RftClearBackup (row_id, sheet_id)
    SELECT r.row_id, r.sheet_id FROM Rows r JOIN #targets tg ON tg.sheet_id = r.sheet_id
    WHERE r.is_deleted = 0 AND (@CutoffDate IS NULL OR r.created_at < @CutoffDate);
  UPDATE r SET is_deleted = 1, deleted_at = SYSUTCDATETIME()
    FROM Rows r JOIN dbo.RftClearBackup b ON b.row_id = r.row_id WHERE r.is_deleted = 0;
  PRINT CONCAT(N'ซ่อนแล้ว ', @@ROWCOUNT, N' แถว (เก็บรายการไว้ใน dbo.RftClearBackup)');
  COMMIT;
END
ELSE PRINT N'ยังไม่เปลี่ยนอะไร — ตั้ง @Confirm = 1 เมื่อตรวจจำนวนแล้ว';
DROP TABLE #targets;

/* UNDO (รันแยกต่างหากถ้าต้องการคืนข้อมูล):
   UPDATE r SET is_deleted = 0, deleted_at = NULL FROM Rows r JOIN dbo.RftClearBackup b ON b.row_id = r.row_id;
*/
