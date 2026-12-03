-- RescueFlow AI
-- Location and volunteer availability support

SET XACT_ABORT ON;

BEGIN TRY

    BEGIN TRANSACTION;

    IF COL_LENGTH('dbo.Donations', 'PickupLatitude') IS NULL
        ALTER TABLE dbo.Donations
        ADD PickupLatitude FLOAT NULL;

    IF COL_LENGTH('dbo.Donations', 'PickupLongitude') IS NULL
        ALTER TABLE dbo.Donations
        ADD PickupLongitude FLOAT NULL;

    IF COL_LENGTH('dbo.NGOProfiles', 'Latitude') IS NULL
        ALTER TABLE dbo.NGOProfiles
        ADD Latitude FLOAT NULL;

    IF COL_LENGTH('dbo.NGOProfiles', 'Longitude') IS NULL
        ALTER TABLE dbo.NGOProfiles
        ADD Longitude FLOAT NULL;

    IF COL_LENGTH('dbo.Users', 'VolunteerLatitude') IS NULL
        ALTER TABLE dbo.Users
        ADD VolunteerLatitude FLOAT NULL;

    IF COL_LENGTH('dbo.Users', 'VolunteerLongitude') IS NULL
        ALTER TABLE dbo.Users
        ADD VolunteerLongitude FLOAT NULL;

    IF COL_LENGTH('dbo.Users', 'IsAvailableForPickup') IS NULL
        ALTER TABLE dbo.Users
        ADD IsAvailableForPickup BIT NOT NULL
        CONSTRAINT DF_Users_IsAvailableForPickup DEFAULT(0);

    IF COL_LENGTH('dbo.Users', 'VolunteerLocationUpdatedAt') IS NULL
        ALTER TABLE dbo.Users
        ADD VolunteerLocationUpdatedAt DATETIME2 NULL;

    COMMIT TRANSACTION;

END TRY
BEGIN CATCH

    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;

    THROW;

END CATCH;
GO

SET XACT_ABORT ON;

BEGIN TRY

    BEGIN TRANSACTION;

    IF OBJECT_ID('dbo.CK_Donations_PickupCoordinates', 'C') IS NULL
        ALTER TABLE dbo.Donations WITH CHECK
        ADD CONSTRAINT CK_Donations_PickupCoordinates
        CHECK (
            (PickupLatitude IS NULL AND PickupLongitude IS NULL)
            OR
            (PickupLatitude IS NOT NULL
             AND PickupLongitude IS NOT NULL
             AND PickupLatitude BETWEEN -90 AND 90
             AND PickupLongitude BETWEEN -180 AND 180)
        );

    IF OBJECT_ID('dbo.CK_NGOProfiles_Coordinates', 'C') IS NULL
        ALTER TABLE dbo.NGOProfiles WITH CHECK
        ADD CONSTRAINT CK_NGOProfiles_Coordinates
        CHECK (
            (Latitude IS NULL AND Longitude IS NULL)
            OR
            (Latitude IS NOT NULL
             AND Longitude IS NOT NULL
             AND Latitude BETWEEN -90 AND 90
             AND Longitude BETWEEN -180 AND 180)
        );

    IF OBJECT_ID('dbo.CK_Users_VolunteerCoordinates', 'C') IS NULL
        ALTER TABLE dbo.Users WITH CHECK
        ADD CONSTRAINT CK_Users_VolunteerCoordinates
        CHECK (
            (VolunteerLatitude IS NULL
             AND VolunteerLongitude IS NULL)
            OR
            (VolunteerLatitude IS NOT NULL
             AND VolunteerLongitude IS NOT NULL
             AND VolunteerLatitude BETWEEN -90 AND 90
             AND VolunteerLongitude BETWEEN -180 AND 180)
        );

    COMMIT TRANSACTION;

    PRINT 'Matching location support added successfully.';

END TRY
BEGIN CATCH

    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;

    THROW;

END CATCH;
GO
