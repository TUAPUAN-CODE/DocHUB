-- DocHUB seed: dashboard "MD Record Problem" (F3QCPP28) — read the numbers without hovering and see the column lines.
--   * chart "จำนวนปัญหาต่อวัน": the value is written on top of every bar (config.labels)
--   * the three summary tables (สรุปเครื่อง × กลุ่มปัญหา, สรุปตามผู้บันทึก, สรุปรายเดือน): vertical column lines (config.colLines)
-- The charts/tables themselves are drawn by the client; this only switches the two options on in the dashboard that metal_detector_record_problem.sql
-- created (it already ran on existing servers and is not run again, so the change is a seed of its own that runs after it). Idempotent.
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;

DECLARE @d UNIQUEIDENTIFIER = 'f1fc4992-3f46-4f93-83b0-a9c323671e3f';

UPDATE w
SET config = JSON_MODIFY(CASE WHEN ISJSON(w.config) = 1 THEN w.config ELSE N'{}' END, '$.labels', CAST(1 AS BIT)),
    updated_at = SYSUTCDATETIME()
FROM DashboardWidgets w
WHERE w.dashboard_id = @d AND w.widget_type = N'bar' AND w.title = N'จำนวนปัญหาต่อวัน';

UPDATE w
SET config = JSON_MODIFY(CASE WHEN ISJSON(w.config) = 1 THEN w.config ELSE N'{}' END, '$.colLines', CAST(1 AS BIT)),
    updated_at = SYSUTCDATETIME()
FROM DashboardWidgets w
WHERE w.dashboard_id = @d AND w.widget_type = N'table';

SELECT N'updated' AS result;
