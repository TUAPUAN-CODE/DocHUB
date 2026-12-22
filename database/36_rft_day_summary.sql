-- DataSheet Pro — Step 36: RFT daily summary (cache, rebuilt from the sheets). The server also creates it by itself when first needed; this file is for DBAs who prefer to run it.
IF OBJECT_ID(N'dbo.RftDaySummary') IS NULL
BEGIN
  CREATE TABLE dbo.RftDaySummary (
    year INT NOT NULL, kind NVARCHAR(8) NOT NULL, day DATE NOT NULL, plant NVARCHAR(8) NULL, pkg NVARCHAR(12) NULL,
    line NVARCHAR(80) NULL, shift NVARCHAR(8) NULL, qty FLOAT NOT NULL, n INT NOT NULL, refreshed_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME());
  CREATE CLUSTERED INDEX IX_RftDaySummary ON dbo.RftDaySummary (year, kind, day);
END
GO
