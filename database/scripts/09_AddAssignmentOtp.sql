SET XACT_ABORT ON;

BEGIN TRANSACTION;

IF COL_LENGTH('dbo.VolunteerAssignments', 'PickupOtpHash') IS NULL
    ALTER TABLE dbo.VolunteerAssignments
    ADD PickupOtpHash NVARCHAR(128) NULL;

IF COL_LENGTH('dbo.VolunteerAssignments', 'PickupOtpExpiresAt') IS NULL
    ALTER TABLE dbo.VolunteerAssignments
    ADD PickupOtpExpiresAt DATETIME2 NULL;

IF COL_LENGTH('dbo.VolunteerAssignments', 'PickupOtpAttempts') IS NULL
    ALTER TABLE dbo.VolunteerAssignments
    ADD PickupOtpAttempts INT NOT NULL DEFAULT(0);

IF COL_LENGTH('dbo.VolunteerAssignments', 'PickupOtpGenerationCount') IS NULL
    ALTER TABLE dbo.VolunteerAssignments
    ADD PickupOtpGenerationCount INT NOT NULL DEFAULT(0);

IF COL_LENGTH('dbo.VolunteerAssignments', 'PickupVerifiedAt') IS NULL
    ALTER TABLE dbo.VolunteerAssignments
    ADD PickupVerifiedAt DATETIME2 NULL;

IF COL_LENGTH('dbo.VolunteerAssignments', 'DeliveryOtpHash') IS NULL
    ALTER TABLE dbo.VolunteerAssignments
    ADD DeliveryOtpHash NVARCHAR(128) NULL;

IF COL_LENGTH('dbo.VolunteerAssignments', 'DeliveryOtpExpiresAt') IS NULL
    ALTER TABLE dbo.VolunteerAssignments
    ADD DeliveryOtpExpiresAt DATETIME2 NULL;

IF COL_LENGTH('dbo.VolunteerAssignments', 'DeliveryOtpAttempts') IS NULL
    ALTER TABLE dbo.VolunteerAssignments
    ADD DeliveryOtpAttempts INT NOT NULL DEFAULT(0);

IF COL_LENGTH('dbo.VolunteerAssignments', 'DeliveryOtpGenerationCount') IS NULL
    ALTER TABLE dbo.VolunteerAssignments
    ADD DeliveryOtpGenerationCount INT NOT NULL DEFAULT(0);

IF COL_LENGTH('dbo.VolunteerAssignments', 'DeliveryVerifiedAt') IS NULL
    ALTER TABLE dbo.VolunteerAssignments
    ADD DeliveryVerifiedAt DATETIME2 NULL;

IF COL_LENGTH('dbo.VolunteerAssignments', 'OtpVersion') IS NULL
    ALTER TABLE dbo.VolunteerAssignments
    ADD OtpVersion UNIQUEIDENTIFIER NOT NULL DEFAULT NEWID();

COMMIT TRANSACTION;

PRINT 'Assignment OTP fields added successfully.';
GO
