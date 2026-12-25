-- DocHUB seed: file "LayOut" with the dashboard "LayOut" (3D model of the factory, widget layout3d — docs/layout.md)
-- Inserted automatically at start-up (src/scripts/migrate.ts → applySeeds), once per database (table AppliedSeeds); written by hand.
-- Skipped when the file is already there. Access is not opened to anyone: people see 🔒 in Application and ask, or an admin gives the file a tag.
SET NOCOUNT ON;
DECLARE @f UNIQUEIDENTIFIER = 'a17c0e52-3d64-4b8e-9a51-6f0c2b7d1e01', @s UNIQUEIDENTIFIER = 'a17c0e52-3d64-4b8e-9a51-6f0c2b7d1e02', @d UNIQUEIDENTIFIER = 'a17c0e52-3d64-4b8e-9a51-6f0c2b7d1e03';
IF EXISTS (SELECT 1 FROM Files WHERE file_id = @f OR (is_deleted = 0 AND file_name = N'LayOut'))
BEGIN SELECT N'skipped (already there)' AS result; RETURN; END;

DECLARE @u UNIQUEIDENTIFIER = (SELECT TOP 1 u.user_id FROM Users u JOIN UserRoles ur ON ur.user_id = u.user_id JOIN Roles r ON r.role_id = ur.role_id
                               WHERE r.role_name = N'admin' AND u.is_active = 1 ORDER BY u.created_at);
IF @u IS NULL SET @u = (SELECT TOP 1 user_id FROM Users WHERE is_active = 1 ORDER BY created_at);
IF @u IS NULL BEGIN SELECT N'skipped (no user yet)' AS result; RETURN; END;

DECLARE @top UNIQUEIDENTIFIER = (SELECT TOP 1 folder_id FROM Folders WHERE is_deleted = 0 AND parent_id IS NULL AND folder_name = N'LayOut' ORDER BY created_at);
IF @top IS NULL BEGIN SET @top = NEWID(); INSERT INTO Folders (folder_id, folder_name, parent_id, created_by) VALUES (@top, N'LayOut', NULL, @u); END;

INSERT INTO Files (file_id, file_name, folder_id, description, icon, color, status, created_by)
VALUES (@f, N'LayOut', @top, N'ผังโรงงาน 3 มิติ และรายการที่อยากให้แก้ในผัง', N'sheet', N'#0EA5E9', N'active', @u);
INSERT INTO Sheets (sheet_id, file_id, sheet_name, sort_order, created_by) VALUES (@s, @f, N'รายการแก้ผัง', 0, @u);
INSERT INTO Columns (sheet_id, column_name, data_type, display_order, width, is_required, created_by)
VALUES (@s, N'วันที่', N'date', 0, 120, 0, @u), (@s, N'ห้อง / พื้นที่', N'varchar', 1, 200, 1, @u), (@s, N'สิ่งที่อยากให้แก้', N'text', 2, 420, 1, @u), (@s, N'แก้แล้ว', N'boolean', 3, 90, 0, @u);
INSERT INTO Dashboards (dashboard_id, file_id, dashboard_name, layout_config, background, sort_order, created_by)
VALUES (@d, @f, N'LayOut', N'{"width":1280,"height":760,"gridSize":8,"snap":true}', N'{"color":"#0D131B","imageUrl":null,"fit":"cover"}', 0, @u);
INSERT INTO DashboardWidgets (widget_id, dashboard_id, widget_type, title, pos_x, pos_y, width, height, z_index, is_locked, config, style_config, data_source)
VALUES (NEWID(), @d, N'layout3d', N'', 12, 12, 1256, 736, 1, 0, N'{}', N'{"showTitle":false,"bg":"transparent","borderWidth":0,"shadow":"none","padding":0}', NULL);

SELECT N'inserted' AS result;
