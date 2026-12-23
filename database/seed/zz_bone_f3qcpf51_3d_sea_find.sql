-- DocHUB seed: the same change as zz_bone_f3qcpf51_3d_sea.sql + zz_bone_f3qcpf51_3d_sea_cards.sql, for a database where the dashboard "Red Meat Bone" does not
-- have the id those two look for (it was copied / made again), so they were skipped. The dashboard is found by its name and by what is on it.
-- Already changed = nothing happens. The copy "Fish Bone" is never touched. When nothing is found the result says what was seen (AppliedSeeds.result and the log).
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @t TABLE (d UNIQUEIDENTIFIER PRIMARY KEY, what NVARCHAR(100) NULL);
INSERT INTO @t (d)
SELECT d.dashboard_id FROM Dashboards d JOIN Files f ON f.file_id = d.file_id
WHERE f.is_deleted = 0 AND (d.dashboard_id = 'e43a81f9-6123-4b74-a160-4baf68307fe6' OR LTRIM(RTRIM(d.dashboard_name)) IN (N'Red Meat Bone', N'Anatomy-Manual'))
  AND d.dashboard_name NOT LIKE N'%Fish Bone%' AND f.file_name NOT LIKE N'%Fish Bone%'
  AND NOT EXISTS (SELECT 1 FROM Folders x WHERE x.folder_id = f.folder_id AND x.folder_name LIKE N'%Fish Bone%')
  AND (SELECT COUNT(*) FROM DashboardWidgets w WHERE w.dashboard_id = d.dashboard_id AND (w.widget_type = N'bone3d' OR (w.widget_type = N'kpi' AND w.title LIKE N'No.[0-9]%') OR (w.widget_type = N'image' AND w.config LIKE N'%09b6d333-cc77-4d35-9816-84fae4da63db%'))) > 0;

DECLARE @d UNIQUEIDENTIFIER, @fish UNIQUEIDENTIFIER, @ds NVARCHAR(MAX), @sheet UNIQUEIDENTIFIER, @shift UNIQUEIDENTIFIER, @series NVARCHAR(MAX),
        @y FLOAT, @bottom FLOAT, @newY FLOAT, @next FLOAT, @up FLOAT, @h FLOAT, @n INT;
WHILE EXISTS (SELECT 1 FROM @t WHERE what IS NULL)
BEGIN
  SELECT TOP 1 @d = d FROM @t WHERE what IS NULL;
  SELECT @fish = NULL, @ds = NULL, @sheet = NULL, @shift = NULL, @series = NULL, @n = 0;

  -- (1) picture → 3D fish
  SELECT TOP 1 @fish = widget_id FROM DashboardWidgets WHERE dashboard_id = @d AND widget_type = N'bone3d';
  IF @fish IS NULL
  BEGIN
    SELECT TOP 1 @fish = widget_id FROM DashboardWidgets WHERE dashboard_id = @d AND widget_type = N'image' AND width >= 400
    ORDER BY CASE WHEN config LIKE N'%09b6d333-cc77-4d35-9816-84fae4da63db%' THEN 0 ELSE 1 END, width * height DESC;
    -- the data of the chart by shift; without that chart: every column "No. …" of the sheet the cards read, by its column กะ
    SELECT TOP 1 @ds = data_source FROM DashboardWidgets WHERE dashboard_id = @d AND widget_type = N'bar' AND ISJSON(data_source) = 1 AND data_source LIKE N'%No.1 %' AND data_source LIKE N'%No.10 %' ORDER BY pos_y;
    IF @ds IS NULL
    BEGIN
      SELECT TOP 1 @sheet = TRY_CAST(JSON_VALUE(data_source, '$.sheetId') AS UNIQUEIDENTIFIER) FROM DashboardWidgets WHERE dashboard_id = @d AND widget_type = N'kpi' AND title LIKE N'No.[0-9]%' AND ISJSON(data_source) = 1;
      SELECT TOP 1 @shift = column_id FROM Columns WHERE sheet_id = @sheet AND is_deleted = 0 AND column_name IN (N'กะ', N'Shift') ORDER BY display_order;
      SELECT @series = STRING_AGG(CAST(CONCAT(N'{"columnId":"', LOWER(CONVERT(NVARCHAR(36), column_id)), N'","aggregation":"sum","label":"', STRING_ESCAPE(column_name, 'json'), N'"}') AS NVARCHAR(MAX)), N',') WITHIN GROUP (ORDER BY display_order)
      FROM Columns WHERE sheet_id = @sheet AND is_deleted = 0 AND column_name LIKE N'No.[0-9]%';
      IF @shift IS NOT NULL AND @series IS NOT NULL
        SET @ds = CONCAT(N'{"sheetId":"', LOWER(CONVERT(NVARCHAR(36), @sheet)), N'","xColumnId":"', LOWER(CONVERT(NVARCHAR(36), @shift)), N'","xBucket":"none","series":[', @series, N'],"limit":10,"filters":[],"sort":"x_asc","groupByColumnId":null}');
    END;
    IF @fish IS NULL OR @ds IS NULL BEGIN UPDATE @t SET what = CASE WHEN @fish IS NULL THEN N'no picture' ELSE N'no data' END WHERE d = @d; CONTINUE; END;
    UPDATE DashboardWidgets SET widget_type = N'bone3d', data_source = @ds,
      style_config = N'{"showTitle":false,"padding":0,"bg":"transparent","borderWidth":0,"shadow":"none"}', updated_at = SYSUTCDATETIME() WHERE widget_id = @fish;
    UPDATE Dashboards SET background = JSON_MODIFY(CASE WHEN ISJSON(background) = 1 THEN background ELSE N'{}' END, '$.theme', N'sea'), updated_at = SYSUTCDATETIME() WHERE dashboard_id = @d;
    UPDATE @t SET what = N'3D fish + sea' WHERE d = @d;
  END;

  -- (2) the old number cards No.1 – No.10 go, everything under the fish moves up
  SELECT @y = pos_y, @bottom = pos_y + height, @h = CASE WHEN height < 700 THEN 700 ELSE height END FROM DashboardWidgets WHERE widget_id = @fish;
  DELETE FROM DashboardWidgets WHERE dashboard_id = @d AND widget_type = N'kpi' AND title LIKE N'No.[0-9]%';
  SET @n = @@ROWCOUNT;
  IF @n > 0
  BEGIN
    UPDATE DashboardWidgets SET config = JSON_MODIFY(CASE WHEN ISJSON(config) = 1 THEN config ELSE N'{}' END, '$.hideRows', CAST(1 AS BIT)), updated_at = SYSUTCDATETIME() WHERE dashboard_id = @d AND widget_type = N'kpi';
    SET @newY = ISNULL((SELECT MAX(pos_y + height) FROM DashboardWidgets WHERE dashboard_id = @d AND widget_id <> @fish AND pos_y + height <= @y), @y - 12) + 12;
    SET @next = (SELECT MIN(pos_y) FROM DashboardWidgets WHERE dashboard_id = @d AND widget_id <> @fish AND pos_y >= @bottom);
    SET @up = ISNULL(@next - (@newY + @h + 12), 0);
    UPDATE DashboardWidgets SET pos_y = @newY, height = @h, updated_at = SYSUTCDATETIME() WHERE widget_id = @fish;
    UPDATE DashboardWidgets SET pos_y = pos_y - @up, updated_at = SYSUTCDATETIME() WHERE dashboard_id = @d AND widget_id <> @fish AND pos_y >= @bottom;
    UPDATE Dashboards SET layout_config = JSON_MODIFY(layout_config, '$.height', CAST(CAST(JSON_VALUE(layout_config, '$.height') AS FLOAT) - @up AS INT)), updated_at = SYSUTCDATETIME()
    WHERE dashboard_id = @d AND ISJSON(layout_config) = 1 AND JSON_VALUE(layout_config, '$.height') IS NOT NULL;
  END;
  UPDATE @t SET what = CONCAT(ISNULL(what, N'already 3D'), N', old cards removed: ', @n) WHERE d = @d;
END;
SELECT LEFT(COALESCE(
  (SELECT STRING_AGG(CONCAT(LEFT(CONVERT(NVARCHAR(36), d), 8), N' ', what), N' | ') FROM @t),
  N'skipped (dashboard not found; picture is on: ' + ISNULL((SELECT STRING_AGG(CONCAT(LEFT(CONVERT(NVARCHAR(36), d.dashboard_id), 8), N' ', d.dashboard_name), N', ') FROM Dashboards d JOIN DashboardWidgets w ON w.dashboard_id = d.dashboard_id WHERE w.config LIKE N'%09b6d333%'), N'nothing') + N')'), 200) AS result;
