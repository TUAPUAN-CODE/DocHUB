-- DocHUB seed: dashboard of F3QCPF51 (Anatomy-Manual / Red Meat Bone). The two lines of text above the filters ("ANATOMY — …" and "UNIT: Pieces …") go and
-- everything under them moves up into the free space. Only those two texts, only on the dashboard with the 3D fish (never "Fish Bone"). Runs once per database.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @gone TABLE (id UNIQUEIDENTIFIER PRIMARY KEY, d UNIQUEIDENTIFIER, y FLOAT);
DECLARE @t TABLE (d UNIQUEIDENTIFIER PRIMARY KEY, up FLOAT);
INSERT INTO @gone (id, d, y)
SELECT w.widget_id, w.dashboard_id, w.pos_y FROM DashboardWidgets w JOIN Dashboards d ON d.dashboard_id = w.dashboard_id
WHERE (d.dashboard_id = 'e43a81f9-6123-4b74-a160-4baf68307fe6' OR LTRIM(RTRIM(d.dashboard_name)) IN (N'Red Meat Bone', N'Anatomy-Manual')) AND d.dashboard_name NOT LIKE N'%Fish Bone%'
  AND w.widget_type = N'text'
  AND (JSON_VALUE(CASE WHEN ISJSON(w.config) = 1 THEN w.config END, '$.text') LIKE N'ANATOMY%ก้างที่พบหลังคัดมือ%' OR JSON_VALUE(CASE WHEN ISJSON(w.config) = 1 THEN w.config END, '$.text') LIKE N'UNIT: Pieces%')
  AND EXISTS (SELECT 1 FROM DashboardWidgets b WHERE b.dashboard_id = w.dashboard_id AND b.widget_type = N'bone3d');
-- the free space = from the first of the two lines down to the first widget that stays (0 when something else stands beside them)
INSERT INTO @t (d, up)
SELECT g.d, ISNULL((SELECT MIN(w.pos_y) FROM DashboardWidgets w WHERE w.dashboard_id = g.d AND w.widget_id NOT IN (SELECT id FROM @gone)), 0) - MIN(g.y) FROM @gone g GROUP BY g.d;
DELETE FROM DashboardWidgets WHERE widget_id IN (SELECT id FROM @gone);
UPDATE w SET pos_y = w.pos_y - t.up, updated_at = SYSUTCDATETIME() FROM DashboardWidgets w JOIN @t t ON t.d = w.dashboard_id WHERE t.up > 0;
UPDATE d SET layout_config = JSON_MODIFY(d.layout_config, '$.height', CAST(CAST(JSON_VALUE(d.layout_config, '$.height') AS FLOAT) - t.up AS INT)), updated_at = SYSUTCDATETIME()
FROM Dashboards d JOIN @t t ON t.d = d.dashboard_id WHERE t.up > 0 AND ISJSON(d.layout_config) = 1 AND JSON_VALUE(d.layout_config, '$.height') IS NOT NULL;
SELECT CONCAT(N'texts removed: ', (SELECT COUNT(*) FROM @gone), N', moved up: ', ISNULL((SELECT MAX(up) FROM @t), 0)) AS result;
