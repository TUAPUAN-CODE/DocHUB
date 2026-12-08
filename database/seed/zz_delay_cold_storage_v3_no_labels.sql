-- DocHUB seed: dashboard "Delay Cold Storage" — chart "น้ำหนัก Delay รายวัน (กก.) แยกตามห้องเย็น" without the numbers on the bars
-- (config.labels off; the values stay in the tooltip). zz_delay_cold_storage_v2_report.sql already ran on existing servers and
-- is not run again, so the change is a seed of its own that runs after it. Idempotent; only that one widget is touched.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;

UPDATE w
SET config = JSON_MODIFY(CASE WHEN ISJSON(w.config) = 1 THEN w.config ELSE N'{}' END, '$.labels', CAST(0 AS BIT)),
    updated_at = SYSUTCDATETIME()
FROM DashboardWidgets w
WHERE w.widget_id = 'e4497121-d4cd-44a4-8a1a-8c7cb9c65bd0' AND w.widget_type = N'bar';

SELECT N'updated' AS result;
