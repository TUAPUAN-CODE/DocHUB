-- DocHUB seed: first folders of the "Application" page (owner's request 2026-12-24): Delay, MD, QH, RFT, น้ำหนัก.
-- Matched by the name shown on the page (or the key of a built-in page). Only groups icons: no access changes. Skipped when an admin
-- has already made a folder; an app that is already in a folder or hidden is left alone; a folder without any app is not made.
SET NOCOUNT ON;
IF EXISTS (SELECT 1 FROM dbo.AppFolders)
    SELECT N'skipped (folders exist)' AS result;
ELSE
BEGIN
    DECLARE @app TABLE (app_key NVARCHAR(80) NOT NULL, kind NVARCHAR(20) NOT NULL, ref_id NVARCHAR(100) NULL, shown NVARCHAR(400) NULL, folder NVARCHAR(100) NULL);
    -- dashboards (apps by themselves, a settings row is optional)
    INSERT INTO @app (app_key, kind, ref_id, shown)
    SELECT N'dash:' + LOWER(CONVERT(NVARCHAR(36), d.dashboard_id)), N'dashboard', LOWER(CONVERT(NVARCHAR(36), d.dashboard_id)), COALESCE(NULLIF(a.app_name, N''), d.dashboard_name)
    FROM dbo.Dashboards d
    JOIN dbo.Files f ON f.file_id = d.file_id AND f.is_deleted = 0
    LEFT JOIN dbo.Apps a ON a.app_key = N'dash:' + LOWER(CONVERT(NVARCHAR(36), d.dashboard_id));
    -- apps an admin added
    INSERT INTO @app (app_key, kind, ref_id, shown)
    SELECT a.app_key, a.kind, a.ref_id, COALESCE(NULLIF(a.app_name, N''), f.file_name, o.folder_name)
    FROM dbo.Apps a
    LEFT JOIN dbo.Files f ON a.kind = N'file' AND f.file_id = TRY_CAST(a.ref_id AS UNIQUEIDENTIFIER)
    LEFT JOIN dbo.Folders o ON a.kind = N'folder' AND o.folder_id = TRY_CAST(a.ref_id AS UNIQUEIDENTIFIER)
    WHERE a.app_key LIKE N'custom:%';
    UPDATE @app SET folder = CASE
        WHEN LOWER(shown) LIKE N'%delay%' THEN N'Delay'
        WHEN LOWER(shown) LIKE N'md %' OR LOWER(shown) LIKE N'% md %' THEN N'MD'
        WHEN LOWER(shown) LIKE N'rp qh%' THEN N'QH'
        WHEN LOWER(shown) LIKE N'checkweigher%' THEN N'น้ำหนัก'
    END;
    -- built-in pages
    INSERT INTO @app (app_key, kind, ref_id, folder) VALUES
        (N'page:mdBeltAnalysis', N'page', N'mdBeltAnalysis', N'MD'), (N'page:mdPipeAnalysis', N'page', N'mdPipeAnalysis', N'MD'),
        (N'page:rftCheck', N'page', N'rftCheck', N'RFT'), (N'page:rftReport', N'page', N'rftReport', N'RFT'),
        (N'page:netweightQc', N'page', N'netweightQc', N'น้ำหนัก'), (N'page:defectRate', N'page', N'defectRate', N'น้ำหนัก');
    DELETE FROM @app WHERE folder IS NULL OR app_key IN (SELECT x.app_key FROM dbo.Apps x WHERE x.is_hidden = 1);

    INSERT INTO dbo.AppFolders (folder_name, color)
    SELECT v.folder_name, v.color
    FROM (VALUES (N'Delay', N'#EF4444'), (N'MD', N'#6A4CE2'), (N'QH', N'#F59E0B'), (N'RFT', N'#16A34A'), (N'น้ำหนัก', N'#0EA5E9')) v (folder_name, color)
    WHERE EXISTS (SELECT 1 FROM @app p WHERE p.folder = v.folder_name);

    UPDATE a SET folder_id = g.folder_id
    FROM dbo.Apps a JOIN @app p ON p.app_key = a.app_key JOIN dbo.AppFolders g ON g.folder_name = p.folder
    WHERE a.folder_id IS NULL;
    INSERT INTO dbo.Apps (app_key, kind, ref_id, folder_id)
    SELECT p.app_key, p.kind, p.ref_id, g.folder_id
    FROM @app p JOIN dbo.AppFolders g ON g.folder_name = p.folder
    WHERE NOT EXISTS (SELECT 1 FROM dbo.Apps x WHERE x.app_key = p.app_key);
    SELECT N'inserted' AS result;
END
