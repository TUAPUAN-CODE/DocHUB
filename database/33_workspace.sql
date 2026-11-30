-- DataSheet Pro — Step 33: Workspace (หน้าเดียวรวมทุกโปรแกรม แถบไอคอนซ้ายแบบ Discord). Idempotent.
--   Users.ui_mode : หน้าที่เปิดหลังเข้าสู่ระบบ — auto (แอปที่ติดตั้ง = Workspace, เบราว์เซอร์ = แบบเดิม) | workspace | classic ; NULL = auto
--   Apps.open_mode: แอปลิงก์เว็บเปิดอย่างไรใน Workspace — auto | embed (แสดงตรงกลาง) | window (หน้าต่างแยก) ; NULL = auto
IF COL_LENGTH(N'dbo.Users', N'ui_mode') IS NULL
    ALTER TABLE dbo.Users ADD ui_mode NVARCHAR(16) NULL;
GO
IF COL_LENGTH(N'dbo.Apps', N'open_mode') IS NULL
    ALTER TABLE dbo.Apps ADD open_mode NVARCHAR(16) NULL;
GO
