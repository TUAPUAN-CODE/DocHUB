-- DocHUB seed: dashboard "Fish Bone" (folder Fish Bone, owner's request 2026-12-25) gets the moving 3D fish of "Red Meat Bone" (widget bone3d) in place of the
-- anatomy picture. "Red Meat Bone" is not touched, and the light background of Fish Bone stays (the sea can be switched on in edit mode).
--   * the fish counts what the chart "ก้างแต่ละส่วน แยกกะ" of the same dashboard counts (No.1–No.10 by shift, sizes <1.25 / >1.25 cm)
--   * the cards around the fish show every part and size, so the old number cards "No.1 …" – "No.10 …" go and what is under the fish moves up; their colours are
--     kept: 0 found = green, no rows = grey, found = red (config.zeroColor / config.color of the fish)
--   * the picture's address stays in config.url. To go back: widget_type = N'image'
-- Only widgets change, no recorded data. Runs once per database; a dashboard that has the 3D fish already is left as it is.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @fo TABLE (id UNIQUEIDENTIFIER PRIMARY KEY);
INSERT INTO @fo (id) SELECT folder_id FROM Folders WHERE is_deleted = 0 AND LTRIM(RTRIM(folder_name)) = N'Fish Bone';
WHILE @@ROWCOUNT > 0
  INSERT INTO @fo (id) SELECT f.folder_id FROM Folders f JOIN @fo p ON p.id = f.parent_id WHERE f.is_deleted = 0 AND f.folder_id NOT IN (SELECT id FROM @fo);
DECLARE @t TABLE (d UNIQUEIDENTIFIER PRIMARY KEY, what NVARCHAR(100) NULL);
INSERT INTO @t (d)
SELECT d.dashboard_id FROM Dashboards d JOIN Files f ON f.file_id = d.file_id AND f.is_deleted = 0
WHERE f.folder_id IN (SELECT id FROM @fo)
  AND EXISTS (SELECT 1 FROM DashboardWidgets w WHERE w.dashboard_id = d.dashboard_id AND w.widget_type = N'image' AND w.width >= 400)
  AND EXISTS (SELECT 1 FROM DashboardWidgets w WHERE w.dashboard_id = d.dashboard_id AND w.widget_type = N'kpi' AND w.title LIKE N'No.[0-9]%')
  AND NOT EXISTS (SELECT 1 FROM DashboardWidgets w WHERE w.dashboard_id = d.dashboard_id AND w.widget_type = N'bone3d');

DECLARE @d UNIQUEIDENTIFIER, @fish UNIQUEIDENTIFIER, @ds NVARCHAR(MAX), @y FLOAT, @bottom FLOAT, @newY FLOAT, @next FLOAT, @up FLOAT, @h FLOAT = 800, @n INT;
WHILE EXISTS (SELECT 1 FROM @t WHERE what IS NULL)
BEGIN
  SELECT TOP 1 @d = d FROM @t WHERE what IS NULL;
  SELECT @fish = NULL, @ds = NULL, @next = NULL, @n = 0;
  SELECT TOP 1 @fish = widget_id, @y = pos_y, @bottom = pos_y + height FROM DashboardWidgets WHERE dashboard_id = @d AND widget_type = N'image' AND width >= 400
  ORDER BY CASE WHEN config LIKE N'%09b6d333-cc77-4d35-9816-84fae4da63db%' THEN 0 ELSE 1 END, width * height DESC;
  SELECT TOP 1 @ds = data_source FROM DashboardWidgets WHERE dashboard_id = @d AND widget_type = N'bar' AND ISJSON(data_source) = 1 AND data_source LIKE N'%No.1 %' AND data_source LIKE N'%No.10 %' ORDER BY pos_y;
  IF @ds IS NULL BEGIN UPDATE @t SET what = N'no chart by shift' WHERE d = @d; CONTINUE; END;

  -- (1) picture → 3D fish
  UPDATE DashboardWidgets SET widget_type = N'bone3d', data_source = @ds,
    config = JSON_MODIFY(JSON_MODIFY(CASE WHEN ISJSON(config) = 1 THEN config ELSE N'{}' END, '$.zeroColor', N'#16A34A'), '$.color', N'#DC2626'),
    style_config = N'{"showTitle":false,"padding":0,"bg":"transparent","borderWidth":0,"shadow":"none"}', updated_at = SYSUTCDATETIME()
  WHERE widget_id = @fish;

  -- (2) the number cards No.1 – No.10 go, the fish and everything under it move into the free space
  DELETE FROM DashboardWidgets WHERE dashboard_id = @d AND widget_type = N'kpi' AND title LIKE N'No.[0-9]%';
  SET @n = @@ROWCOUNT;
  SET @newY = ISNULL((SELECT MAX(pos_y + height) FROM DashboardWidgets WHERE dashboard_id = @d AND widget_id <> @fish AND pos_y + height <= @y), @y - 12) + 12;
  SET @next = (SELECT MIN(pos_y) FROM DashboardWidgets WHERE dashboard_id = @d AND widget_id <> @fish AND pos_y >= @bottom);
  SET @up = ISNULL(@next - (@newY + @h + 12), 0);
  UPDATE DashboardWidgets SET pos_y = @newY, height = @h, updated_at = SYSUTCDATETIME() WHERE widget_id = @fish;
  UPDATE DashboardWidgets SET pos_y = pos_y - @up, updated_at = SYSUTCDATETIME() WHERE dashboard_id = @d AND widget_id <> @fish AND pos_y >= @bottom;
  UPDATE Dashboards SET layout_config = JSON_MODIFY(layout_config, '$.height', CAST(CAST(JSON_VALUE(layout_config, '$.height') AS FLOAT) - @up AS INT)), updated_at = SYSUTCDATETIME()
  WHERE dashboard_id = @d AND ISJSON(layout_config) = 1 AND JSON_VALUE(layout_config, '$.height') IS NOT NULL;
  UPDATE @t SET what = CONCAT(N'3D fish, old cards removed: ', @n) WHERE d = @d;
END;
SELECT LEFT(COALESCE((SELECT STRING_AGG(CONCAT(LEFT(CONVERT(NVARCHAR(36), d), 8), N' ', what), N' | ') FROM @t), N'skipped (no dashboard with the anatomy picture in Fish Bone)'), 200) AS result;
