SET XACT_ABORT ON;

BEGIN TRANSACTION;

IF COL_LENGTH('dbo.Donations', 'PreparedAt') IS NULL
    ALTER TABLE dbo.Donations
    ADD PreparedAt DATETIME2 NULL;

IF COL_LENGTH('dbo.Donations', 'FoodExpiresAt') IS NULL
    ALTER TABLE dbo.Donations
    ADD FoodExpiresAt DATETIME2 NULL;

IF COL_LENGTH('dbo.Donations', 'AllergenInformation') IS NULL
    ALTER TABLE dbo.Donations
    ADD AllergenInformation NVARCHAR(500) NULL;

COMMIT TRANSACTION;

PRINT 'Food safety details added successfully.';
GO
