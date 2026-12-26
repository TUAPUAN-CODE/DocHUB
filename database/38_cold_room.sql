-- DataSheet Pro — Step 38: cold room temperature report F3QCRM02 (docs/COLD_ROOM.md). Idempotent.
-- ColdRoomSamples: the room's probe / set point as read from the XWEB every 5 minutes (the graph behind "defrost or really too warm").
-- ColdRoomRecords: which 4-hourly rounds are already in the report, and the row they made (a round is never written twice).
IF OBJECT_ID(N'dbo.ColdRoomSamples', N'U') IS NULL
    CREATE TABLE dbo.ColdRoomSamples (
        room_key    NVARCHAR(40) NOT NULL,
        sampled_at  DATETIME2(0) NOT NULL,          -- UTC
        temp        FLOAT        NULL,              -- NULL = the XWEB had no value one can trust (no link / off / maintenance)
        setpoint    FLOAT        NULL,
        defrost     BIT          NULL,              -- the controller's own defrost status, when it has such a point
        CONSTRAINT PK_ColdRoomSamples PRIMARY KEY CLUSTERED (room_key, sampled_at)
    );
GO
IF OBJECT_ID(N'dbo.ColdRoomRecords', N'U') IS NULL
    CREATE TABLE dbo.ColdRoomRecords (
        slot_at     DATETIME2(0)     NOT NULL,      -- UTC, the round (00 04 08 12 16 20 Thai time)
        room_key    NVARCHAR(40)     NOT NULL,
        room_name   NVARCHAR(100)    NOT NULL,
        sheet_id    UNIQUEIDENTIFIER NOT NULL,
        row_id      UNIQUEIDENTIFIER NOT NULL,
        read_at     DATETIME2(0)     NULL,          -- UTC, NULL = nothing could be read in this round
        temp        FLOAT            NULL,
        setpoint    FLOAT            NULL,
        target      FLOAT            NULL,
        verdict     NVARCHAR(20)     NOT NULL,      -- pass | defrost | real | watch | unknown | nodata | notarget
        is_final    BIT              NOT NULL,
        written     NVARCHAR(MAX)    NULL,          -- the texts the system wrote: a cell a person has changed is never overwritten
        created_at  DATETIME2(0)     NOT NULL CONSTRAINT DF_ColdRoomRecords_Cr DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_ColdRoomRecords PRIMARY KEY CLUSTERED (slot_at, room_key)
    );
