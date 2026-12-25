-- DocHUB seed: dashboard "Fish Bone" (folder Fish Bone, owner's request 2026-12-25) gets the sea of "Red Meat Bone" as its background (background.theme = "sea").
-- After zz_fish_bone_zz_3d_fish.sql. Only the dashboard with the 3D fish / the anatomy picture. As on Red Meat Bone the two lines of text above the filters ("ANATOMY — …",
-- "UNIT: Pieces …") go, they cannot be read on the bright water, and everything under them moves up. No recorded data is touched; the background colour set before
-- stays in the settings. Runs once per database. To go back: edit mode → พื้นหลังทะเล off.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @fo TABLE (id UNIQUEIDENTIFIER PRIMARY KEY);
INSERT INTO @fo (id) SELECT folder_id FROM Folders WHERE is_deleted = 0 AND LTRIM(RTRIM(folder_name)) = N'Fish Bone';
WHILE @@ROWCOUNT > 0
  INSERT INTO @fo (id) SELECT f.folder_id FROM Folders f JOIN @fo p ON p.id = f.parent_id WHERE f.is_deleted = 0 AND f.folder_id NOT IN (SELECT id FROM @fo);
DECLARE @d TABLE (id UNIQUEIDENTIFIER PRIMARY KEY);
INSERT INTO @d (id)
SELECT d.dashboard_id FROM Dashboards d JOIN Files f ON f.file_id = d.file_id AND f.is_deleted = 0
WHERE f.folder_id IN (SELECT id FROM @fo)
  AND EXISTS (SELECT 1 FROM DashboardWidgets w WHERE w.dashboard_id = d.dashboard_id AND (w.widget_type = N'bone3d' OR w.config LIKE N'%09b6d333-cc77-4d35-9816-84fae4da63db%'));
UPDATE Dashboards SET background = JSON_MODIFY(CASE WHEN ISJSON(background) = 1 THEN background ELSE N'{}' END, '$.theme', N'sea'), updated_at = SYSUTCDATETIME()
WHERE dashboard_id IN (SELECT id FROM @d);

DECLARE @gone TABLE (id UNIQUEIDENTIFIER PRIMARY KEY, d UNIQUEIDENTIFIER, y FLOAT);
DECLARE @t TABLE (d UNIQUEIDENTIFIER PRIMARY KEY, up FLOAT);
INSERT INTO @gone (id, d, y)
SELECT w.widget_id, w.dashboard_id, w.pos_y FROM DashboardWidgets w
WHERE w.dashboard_id IN (SELECT id FROM @d) AND w.widget_type = N'text'
  AND (JSON_VALUE(CASE WHEN ISJSON(w.config) = 1 THEN w.config END, '$.text') LIKE N'ANATOMY%ก้างที่พบหลังคัดมือ%' OR JSON_VALUE(CASE WHEN ISJSON(w.config) = 1 THEN w.config END, '$.text') LIKE N'UNIT: Pieces%');
-- the free space = from the first of the two lines down to the first widget that stays (0 when something else stands beside them)
INSERT INTO @t (d, up)
SELECT g.d, ISNULL((SELECT MIN(w.pos_y) FROM DashboardWidgets w WHERE w.dashboard_id = g.d AND w.widget_id NOT IN (SELECT id FROM @gone)), 0) - MIN(g.y) FROM @gone g GROUP BY g.d;
DELETE FROM DashboardWidgets WHERE widget_id IN (SELECT id FROM @gone);
UPDATE w SET pos_y = w.pos_y - t.up, updated_at = SYSUTCDATETIME() FROM DashboardWidgets w JOIN @t t ON t.d = w.dashboard_id WHERE t.up > 0;
UPDATE d SET layout_config = JSON_MODIFY(d.layout_config, '$.height', CAST(CAST(JSON_VALUE(d.layout_config, '$.height') AS FLOAT) - t.up AS INT)), updated_at = SYSUTCDATETIME()
FROM Dashboards d JOIN @t t ON t.d = d.dashboard_id WHERE t.up > 0 AND ISJSON(d.layout_config) = 1 AND JSON_VALUE(d.layout_config, '$.height') IS NOT NULL;
SELECT CONCAT(N'sea background: ', (SELECT COUNT(*) FROM @d), N', texts removed: ', (SELECT COUNT(*) FROM @gone)) AS result;
