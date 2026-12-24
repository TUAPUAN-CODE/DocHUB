-- DataSheet Pro — Step 37: folders of the "Application" page (group apps, e.g. "Delay"). An app is in one folder at most
-- (Apps.folder_id; NULL = on the page itself). A folder only groups icons: it changes nobody's access. Idempotent.
IF OBJECT_ID(N'dbo.AppFolders', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AppFolders (
        folder_id    UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_AppFolders PRIMARY KEY CONSTRAINT DF_AppFolders_Id DEFAULT NEWID(),
        folder_name  NVARCHAR(100)    NOT NULL,
        color        NVARCHAR(20)     NULL,
        sort_order   INT              NULL,
        created_by   UNIQUEIDENTIFIER NULL,
        created_at   DATETIME2        NOT NULL CONSTRAINT DF_AppFolders_Cr DEFAULT SYSUTCDATETIME(),
        updated_by   UNIQUEIDENTIFIER NULL,
        updated_at   DATETIME2        NOT NULL CONSTRAINT DF_AppFolders_Up DEFAULT SYSUTCDATETIME()
    );
END
GO
IF COL_LENGTH(N'dbo.Apps', N'folder_id') IS NULL
    ALTER TABLE dbo.Apps ADD folder_id UNIQUEIDENTIFIER NULL;
