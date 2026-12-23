-- DocHUB seed: the 3D fish (widget bone3d) gets more height (700 → 800), so the skeleton is as large as in the anatomy picture; everything under it moves down by
-- the same 100. Only where the fish still has the height the earlier seeds gave it: a size somebody chose stays. Runs once per database.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @t TABLE (d UNIQUEIDENTIFIER PRIMARY KEY, fish UNIQUEIDENTIFIER, bottom FLOAT);
INSERT INTO @t (d, fish, bottom)
SELECT dashboard_id, MIN(CAST(widget_id AS CHAR(36))), MAX(pos_y + height) FROM DashboardWidgets WHERE widget_type = N'bone3d' AND height = 700 GROUP BY dashboard_id HAVING COUNT(*) = 1;
UPDATE w SET pos_y = w.pos_y + 100, updated_at = SYSUTCDATETIME() FROM DashboardWidgets w JOIN @t t ON t.d = w.dashboard_id WHERE w.widget_id <> t.fish AND w.pos_y >= t.bottom;
UPDATE w SET height = 800, updated_at = SYSUTCDATETIME() FROM DashboardWidgets w JOIN @t t ON t.fish = w.widget_id;
UPDATE d SET layout_config = JSON_MODIFY(d.layout_config, '$.height', CAST(CAST(JSON_VALUE(d.layout_config, '$.height') AS FLOAT) + 100 AS INT)), updated_at = SYSUTCDATETIME()
FROM Dashboards d JOIN @t t ON t.d = d.dashboard_id WHERE ISJSON(d.layout_config) = 1 AND JSON_VALUE(d.layout_config, '$.height') IS NOT NULL;
SELECT CONCAT(N'larger 3D fish: ', (SELECT COUNT(*) FROM @t)) AS result;
