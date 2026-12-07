-- DataSheet Pro — Step 34: RFT Report ITC-SK — the report of every file that was checked / imported (which sheet, column, row, line
-- has a problem). One row per file name + kind (the newest check replaces the older one). Idempotent.
IF OBJECT_ID(N'dbo.RftChecks', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RftChecks (
        check_id     UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_RftChecks PRIMARY KEY DEFAULT NEWID(),
        file_name    NVARCHAR(260)    NOT NULL,
        kind         NVARCHAR(20)     NOT NULL,            -- ir_line | ir_wh | sap
        period_year  INT              NULL,
        period_month INT              NULL,
        plant        NVARCHAR(10)     NULL,
        status       NVARCHAR(10)     NOT NULL,            -- ok | warn | error
        rows_read    INT              NOT NULL DEFAULT 0,
        rows_kept    INT              NOT NULL DEFAULT 0,
        report_json  NVARCHAR(MAX)    NOT NULL,
        checked_by   UNIQUEIDENTIFIER NULL,
        checked_at   DATETIME2        NOT NULL CONSTRAINT DF_RftChecks_At DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_RftChecks_File ON dbo.RftChecks (file_name, kind);
    CREATE INDEX IX_RftChecks_Period ON dbo.RftChecks (period_year, period_month);
END
GO
