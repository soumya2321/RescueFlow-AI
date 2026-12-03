-- RescueFlow AI
-- Automatic donation expiration support
-- Run after database upgrades 07, 08 and 09.

SET XACT_ABORT ON;

BEGIN TRY

    BEGIN TRANSACTION;

    IF OBJECT_ID('dbo.VolunteerAssignments', 'U') IS NULL
        THROW 50001, 'VolunteerAssignments table missing.', 1;

    IF COL_LENGTH('dbo.VolunteerAssignments', 'OtpVersion') IS NULL
        THROW 50002, 'Apply OTP database upgrade first.', 1;

    IF COL_LENGTH('dbo.Donations', 'FoodExpiresAt') IS NULL
        THROW 50003, 'Apply food safety database upgrades first.', 1;

    -- Inspect existing assignment status constraints.
    -- Unknown constraints are not removed automatically.

    IF EXISTS (
        SELECT 1
        FROM sys.check_constraints
        WHERE parent_object_id =
            OBJECT_ID('dbo.VolunteerAssignments')
          AND definition LIKE '%Status%'
          AND name NOT IN (
              'CK_VolunteerAssignments_Status',
              'CK_VA_Status'
          )
    )
        THROW 50004, 'Unknown assignment status constraint. Review before continuing.', 1;

    -- Validate existing records before replacing constraints.

    IF EXISTS (
        SELECT 1
        FROM dbo.VolunteerAssignments
        WHERE Status IS NULL
           OR Status NOT IN (
               'Assigned',
               'PickedUp',
               'Delivered',
               'Completed',
               'Cancelled',
               'Failed',
               'Expired'
           )
    )
        THROW 50005, 'Unexpected existing assignment status. Review records first.', 1;

    IF OBJECT_ID(
        'dbo.CK_VolunteerAssignments_Status', 'C'
    ) IS NOT NULL
        ALTER TABLE dbo.VolunteerAssignments
        DROP CONSTRAINT CK_VolunteerAssignments_Status;

    IF OBJECT_ID(
        'dbo.CK_VA_Status', 'C'
    ) IS NOT NULL
        ALTER TABLE dbo.VolunteerAssignments
        DROP CONSTRAINT CK_VA_Status;

    ALTER TABLE dbo.VolunteerAssignments WITH CHECK
    ADD CONSTRAINT CK_VolunteerAssignments_Status
    CHECK (
        Status IN (
            'Assigned',
            'PickedUp',
            'Delivered',
            'Completed',
            'Cancelled',
            'Failed',
            'Expired'
        )
    );

    -- Indexes for periodic expiration queries.

    IF NOT EXISTS (
        SELECT 1
        FROM sys.indexes
        WHERE object_id = OBJECT_ID('dbo.Donations')
          AND name = 'IX_Donations_Status_PickupDeadline'
    )
    BEGIN
        CREATE INDEX IX_Donations_Status_PickupDeadline
        ON dbo.Donations(Status, PickupDeadline);
    END;

    IF NOT EXISTS (
        SELECT 1
        FROM sys.indexes
        WHERE object_id = OBJECT_ID('dbo.Donations')
          AND name = 'IX_Donations_Status_FoodExpiresAt'
    )
    BEGIN
        CREATE INDEX IX_Donations_Status_FoodExpiresAt
        ON dbo.Donations(Status, FoodExpiresAt);
    END;

    COMMIT TRANSACTION;

    PRINT 'Expiration database support added successfully.';

END TRY
BEGIN CATCH

    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;

    THROW;

END CATCH;
GO
