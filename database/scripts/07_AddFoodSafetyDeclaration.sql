SET XACT_ABORT ON;

BEGIN TRANSACTION;

IF COL_LENGTH('dbo.Donations', 'NoVisibleSpoilage') IS NULL
    ALTER TABLE dbo.Donations
    ADD NoVisibleSpoilage BIT NOT NULL
        CONSTRAINT DF_Donations_NoVisibleSpoilage DEFAULT (0);

IF COL_LENGTH('dbo.Donations', 'ProperStorageConfirmed') IS NULL
    ALTER TABLE dbo.Donations
    ADD ProperStorageConfirmed BIT NOT NULL
        CONSTRAINT DF_Donations_ProperStorage DEFAULT (0);

IF COL_LENGTH('dbo.Donations', 'SafePackagingConfirmed') IS NULL
    ALTER TABLE dbo.Donations
    ADD SafePackagingConfirmed BIT NOT NULL
        CONSTRAINT DF_Donations_SafePackaging DEFAULT (0);

IF COL_LENGTH('dbo.Donations', 'WithinConsumptionPeriod') IS NULL
    ALTER TABLE dbo.Donations
    ADD WithinConsumptionPeriod BIT NOT NULL
        CONSTRAINT DF_Donations_ConsumptionPeriod DEFAULT (0);

IF COL_LENGTH('dbo.Donations', 'FoodInformationConfirmed') IS NULL
    ALTER TABLE dbo.Donations
    ADD FoodInformationConfirmed BIT NOT NULL
        CONSTRAINT DF_Donations_FoodInformation DEFAULT (0);

IF COL_LENGTH('dbo.Donations', 'SafetyDeclaredAt') IS NULL
    ALTER TABLE dbo.Donations
    ADD SafetyDeclaredAt DATETIME2 NULL;

COMMIT TRANSACTION;

PRINT 'Food safety declaration columns added successfully.';
GO
