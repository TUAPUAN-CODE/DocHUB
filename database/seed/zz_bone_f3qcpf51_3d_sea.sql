-- DocHUB seed: dashboard of F3QCPF51 (Red Meat Bone, first called Anatomy-Manual) — the anatomy picture becomes the 3D fish (widget "bone3d") and the
-- background becomes the sea (background.theme = "sea"). Same place, same size; no other widget is touched. Runs once per database.
-- The 3D fish counts what the chart "ก้างแต่ละส่วน แยกกะ" of the same dashboard counts (its data source is copied: No.1–No.10 by shift).
-- The picture's address stays in config.url: it is shown when a browser has no WebGL. To go back: widget_type = N'image', theme = null.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @d UNIQUEIDENTIFIER = 'e43a81f9-6123-4b74-a160-4baf68307fe6', @pic UNIQUEIDENTIFIER, @ds NVARCHAR(MAX);
SELECT TOP 1 @pic = widget_id FROM DashboardWidgets WHERE dashboard_id = @d AND widget_type = N'image' AND width >= 600 ORDER BY CASE WHEN config LIKE N'%09b6d333-cc77-4d35-9816-84fae4da63db%' THEN 0 ELSE 1 END, width * height DESC;
SELECT TOP 1 @ds = data_source FROM DashboardWidgets WHERE dashboard_id = @d AND widget_type = N'bar' AND ISJSON(data_source) = 1 AND data_source LIKE N'%No.1 %' AND data_source LIKE N'%No.10 %' ORDER BY pos_y;
IF @pic IS NULL OR @ds IS NULL BEGIN SELECT N'skipped (picture or chart not found)' AS result; RETURN; END;
UPDATE DashboardWidgets SET widget_type = N'bone3d', data_source = @ds,
  style_config = N'{"showTitle":false,"padding":0,"bg":"transparent","borderWidth":0,"shadow":"none"}', updated_at = SYSUTCDATETIME()
WHERE widget_id = @pic;
UPDATE Dashboards SET background = JSON_MODIFY(CASE WHEN ISJSON(background) = 1 THEN background ELSE N'{}' END, '$.theme', N'sea'), updated_at = SYSUTCDATETIME() WHERE dashboard_id = @d;
SELECT N'3D fish + sea' AS result;
