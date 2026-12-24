-- DocHUB seed: dashboard "Fish Bone" (folder Fish Bone, owner's request 2026-12-24; "Red Meat Bone" is not touched).
--   (1) the date filter starts with the last 7 days (config.defaultPeriod = '7d') instead of today only — a choice already made there stays
--   (2) the cards "No.…" and "ก้างที่พบรวม": 0 bones found = green (config.zeroColor); with no rows at all the number is grey; found = the card's own colour
-- Runs once per database; both can be changed in the dashboard's edit mode.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
DECLARE @fo TABLE (id UNIQUEIDENTIFIER PRIMARY KEY);
INSERT INTO @fo (id) SELECT folder_id FROM Folders WHERE is_deleted = 0 AND LTRIM(RTRIM(folder_name)) = N'Fish Bone';
WHILE @@ROWCOUNT > 0
  INSERT INTO @fo (id) SELECT f.folder_id FROM Folders f JOIN @fo p ON p.id = f.parent_id WHERE f.is_deleted = 0 AND f.folder_id NOT IN (SELECT id FROM @fo);
DECLARE @d TABLE (id UNIQUEIDENTIFIER PRIMARY KEY);
INSERT INTO @d (id)
SELECT d.dashboard_id FROM Dashboards d JOIN Files f ON f.file_id = d.file_id AND f.is_deleted = 0
WHERE f.folder_id IN (SELECT id FROM @fo) AND EXISTS (SELECT 1 FROM DashboardWidgets w WHERE w.dashboard_id = d.dashboard_id AND w.widget_type = N'kpi' AND w.title LIKE N'No.[0-9]%');
DECLARE @a INT, @b INT;
UPDATE DashboardWidgets SET config = JSON_MODIFY(config, '$.defaultPeriod', N'7d'), updated_at = SYSUTCDATETIME()
WHERE dashboard_id IN (SELECT id FROM @d) AND widget_type = N'slicer' AND ISJSON(config) = 1 AND JSON_VALUE(config, '$.mode') = N'date'
  AND JSON_VALUE(config, '$.defaultPeriod') IS NULL AND ISNULL(JSON_VALUE(config, '$.defaultToday'), N'true') <> N'false';
SET @a = @@ROWCOUNT;
UPDATE DashboardWidgets SET config = JSON_MODIFY(config, '$.zeroColor', N'#16A34A'), updated_at = SYSUTCDATETIME()
WHERE dashboard_id IN (SELECT id FROM @d) AND widget_type = N'kpi' AND ISJSON(config) = 1 AND JSON_VALUE(config, '$.zeroColor') IS NULL
  AND (title LIKE N'No.[0-9]%' OR title LIKE N'ก้างที่พบรวม%');
SET @b = @@ROWCOUNT;
SELECT CONCAT(N'7-day filters: ', @a, N', cards with green 0: ', @b) AS result;
