-- DocHUB seed: dashboard of F3QCPF51 (Red Meat Bone), after zz_bone_f3qcpf51_3d_sea.sql. The cards of the 3D fish now show every part and its sizes, so the
-- old number cards "No.1 …" – "No.10 …" are taken out; the fish and everything under it move up into the free space, and the number cards that stay
-- no longer say "จาก N แถว" (config.hideRows). Only this dashboard. Runs once per database. (The old cards are still written in bone_f3qcpf51.sql.)
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @d UNIQUEIDENTIFIER = 'e43a81f9-6123-4b74-a160-4baf68307fe6', @fish UNIQUEIDENTIFIER, @y FLOAT, @bottom FLOAT, @newY FLOAT, @next FLOAT, @up FLOAT, @h FLOAT = 700, @n INT;
SELECT TOP 1 @fish = widget_id, @y = pos_y, @bottom = pos_y + height FROM DashboardWidgets WHERE dashboard_id = @d AND widget_type = N'bone3d' ORDER BY pos_y;
IF @fish IS NULL BEGIN SELECT N'skipped (no 3D fish)' AS result; RETURN; END;
DELETE FROM DashboardWidgets WHERE dashboard_id = @d AND widget_type = N'kpi' AND title LIKE N'No.[0-9]%';
SET @n = @@ROWCOUNT;
UPDATE DashboardWidgets SET config = JSON_MODIFY(CASE WHEN ISJSON(config) = 1 THEN config ELSE N'{}' END, '$.hideRows', CAST(1 AS BIT)), updated_at = SYSUTCDATETIME()
WHERE dashboard_id = @d AND widget_type = N'kpi';
IF @n > 0
BEGIN
  SET @newY = ISNULL((SELECT MAX(pos_y + height) FROM DashboardWidgets WHERE dashboard_id = @d AND widget_id <> @fish AND pos_y + height <= @y), @y - 12) + 12;
  SET @next = (SELECT MIN(pos_y) FROM DashboardWidgets WHERE dashboard_id = @d AND widget_id <> @fish AND pos_y >= @bottom);
  SET @up = ISNULL(@next - (@newY + @h + 12), 0);
  UPDATE DashboardWidgets SET pos_y = @newY, height = @h, updated_at = SYSUTCDATETIME() WHERE widget_id = @fish;
  UPDATE DashboardWidgets SET pos_y = pos_y - @up, updated_at = SYSUTCDATETIME() WHERE dashboard_id = @d AND widget_id <> @fish AND pos_y >= @bottom;
  UPDATE Dashboards SET layout_config = JSON_MODIFY(layout_config, '$.height', CAST(CAST(JSON_VALUE(layout_config, '$.height') AS FLOAT) - @up AS INT)), updated_at = SYSUTCDATETIME()
  WHERE dashboard_id = @d AND ISJSON(layout_config) = 1 AND JSON_VALUE(layout_config, '$.height') IS NOT NULL;
END;
SELECT CONCAT(N'old cards removed: ', @n) AS result;
