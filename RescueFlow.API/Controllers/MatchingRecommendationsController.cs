using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RescueFlow.API.Data;
using RescueFlow.API.Services;

namespace RescueFlow.API.Controllers
{
    [ApiController]
    [Authorize]
    [Route("api/matching-recommendations")]
    [ResponseCache(NoStore = true,
        Location = ResponseCacheLocation.None)]
    public sealed class MatchingRecommendationsController
        : ControllerBase
    {
        private readonly RescueFlowDbContext _db;
        private readonly IntelligentMatchingService _matching;

        public MatchingRecommendationsController(
            RescueFlowDbContext db,
            IntelligentMatchingService matching)
        {
            _db = db;
            _matching = matching;
        }

        private int CurrentUserId()
        {
            return int.TryParse(
                User.FindFirstValue(
                    ClaimTypes.NameIdentifier),
                out var id)
                ? id
                : 0;
        }

        private static bool SameUnit(
            string? first,
            string? second)
        {
            return !string.IsNullOrWhiteSpace(first) &&
                   !string.IsNullOrWhiteSpace(second) &&
                   string.Equals(
                       first.Trim(),
                       second.Trim(),
                       StringComparison.OrdinalIgnoreCase);
        }

        // ==========================================
        // NGO RECOMMENDATIONS FOR DONORS
        // ==========================================

        [Authorize(Roles = "Donor")]
        [HttpGet("ngos/{donationId:int}")]
        public async Task<IActionResult> RecommendNgos(
            int donationId,
            CancellationToken cancellationToken)
        {
            var userId = CurrentUserId();

            if (userId <= 0)
                return Unauthorized();

            var donation = await _db.Donations
                .AsNoTracking()
                .FirstOrDefaultAsync(
                    d => d.DonationId == donationId &&
                         d.DonorId == userId,
                    cancellationToken);

            if (donation == null)
                return NotFound();

            var now = DateTime.UtcNow;

            if (donation.Status != "Available" ||
                donation.PickupDeadline <= now ||
                (donation.FoodExpiresAt.HasValue &&
                 donation.FoodExpiresAt.Value <= now))
            {
                return BadRequest(new
                {
                    message = "Recommendations are only available for active, unexpired donations."
                });
            }

            if (!donation.NoVisibleSpoilage ||
                !donation.ProperStorageConfirmed ||
                !donation.SafePackagingConfirmed ||
                !donation.WithinConsumptionPeriod ||
                !donation.FoodInformationConfirmed ||
                donation.SafetyDeclaredAt == null ||
                donation.PreparedAt == null ||
                donation.FoodExpiresAt == null ||
                string.IsNullOrWhiteSpace(
                    donation.AllergenInformation))
            {
                return BadRequest(new
                {
                    message = "Complete the food safety declaration before requesting recommendations."
                });
            }

            // Only active and approved NGO accounts.

            var profiles = await _db.NGOProfiles
                .AsNoTracking()
                .Where(n =>
                    n.IsVerified &&
                    n.VerificationStatus == "Approved" &&
                    n.User.IsActive &&
                    n.User.Role == "NGO" &&
                    n.MaximumCapacity > 0)
                .Select(n => new
                {
                    n.NGOProfileId,
                    n.UserId,
                    n.OrganizationName,
                    n.MaximumCapacity,
                    n.CapacityUnit,
                    n.Latitude,
                    n.Longitude
                })
                .ToListAsync(cancellationToken);

            // Retrieve active food category preferences.

            var profileIds = profiles
                .Select(n => n.NGOProfileId)
                .ToList();

            var activeCategories =
                await _db.NGOAcceptedCategories
                    .AsNoTracking()
                    .Where(c =>
                        c.IsActive &&
                        profileIds.Contains(c.NGOProfileId))
                    .Select(c => new
                    {
                        c.NGOProfileId,
                        c.FoodCategory
                    })
                    .ToListAsync(cancellationToken);

            var categoryLookup = activeCategories
                .ToLookup(c => c.NGOProfileId);

            // Current NGO workload and reserved capacity.

            var activeDonations = await _db.Donations
                .AsNoTracking()
                .Where(d =>
                    d.AcceptedByNgoId.HasValue &&
                    (d.Status == "Accepted" ||
                     d.Status == "Assigned" ||
                     d.Status == "PickedUp" ||
                     d.Status == "Delivered"))
                .Select(d => new
                {
                    NgoId = d.AcceptedByNgoId!.Value,
                    d.Quantity,
                    d.Unit
                })
                .ToListAsync(cancellationToken);

            var workloadLookup = activeDonations
                .ToLookup(d => d.NgoId);

            var recommendations =
                new List<NgoRecommendation>();

            foreach (var ngo in profiles)
            {
                cancellationToken
                    .ThrowIfCancellationRequested();

                // Do not compare kilograms with meals,
                // litres, packets or other units.

                if (!SameUnit(
                    donation.Unit,
                    ngo.CapacityUnit))
                {
                    continue;
                }

                var workload =
                    workloadLookup[ngo.UserId].ToList();

                // If active donations use incompatible
                // units, remaining capacity is uncertain.

                if (workload.Any(d =>
                    !SameUnit(d.Unit, ngo.CapacityUnit)))
                {
                    continue;
                }

                var reservedCapacity = workload
                    .Sum(d => d.Quantity);

                var availableCapacity = Math.Max(
                    0m,
                    ngo.MaximumCapacity -
                    reservedCapacity);

                if (availableCapacity < donation.Quantity)
                    continue;

                var distance =
                    _matching.CalculateDistanceKm(
                        donation.PickupLatitude,
                        donation.PickupLongitude,
                        ngo.Latitude,
                        ngo.Longitude);

                // Compare against the NGO's active preferences.

                var categoryCompatible =
                    categoryLookup[ngo.NGOProfileId]
                        .Any(c => string.Equals(
                            c.FoodCategory.Trim(),
                            donation.FoodCategory.Trim(),
                            StringComparison.OrdinalIgnoreCase));

                var match = _matching.ScoreNgo(
                    distance,
                    donation.Quantity,
                    availableCapacity,
                    compatibleUnit: true,
                    categoryCompatible: categoryCompatible,
                    activeDonations: workload.Count,
                    urgencyScore:
                        (double)donation.UrgencyScore);

                recommendations.Add(
                    new NgoRecommendation(
                        ngo.UserId,
                        ngo.OrganizationName,
                        ngo.MaximumCapacity,
                        availableCapacity,
                        ngo.CapacityUnit,
                        workload.Count,
                        categoryCompatible,
                        match));
            }

            var ranked = recommendations
                .OrderByDescending(r => r.Match.Score)
                .ThenBy(r =>
                    r.Match.DistanceKm ??
                    double.PositiveInfinity)
                .ThenBy(r => r.ActiveDonations)
                .ThenBy(r => r.NgoUserId)
                .Take(10)
                .ToList();

            return Ok(new
            {
                donation.DonationId,
                donation.FoodName,
                donation.FoodCategory,
                donation.Quantity,
                donation.Unit,
                donation.UrgencyLevel,
                algorithm = "Weighted rule-based matching",
                categoryCompatibilityVerified = true,
                maximumCurrentlyAchievableScore = 100,
                generatedAt = DateTime.UtcNow,
                totalEligible = recommendations.Count,
                recommendations = ranked
            });
        }

        // ==========================================
        // VOLUNTEER RECOMMENDATIONS FOR NGOs
        // ==========================================

        [Authorize(Roles = "NGO")]
        [HttpGet("volunteers/{donationId:int}")]
        public async Task<IActionResult> RecommendVolunteers(
            int donationId,
            CancellationToken cancellationToken)
        {
            var userId = CurrentUserId();

            if (userId <= 0)
                return Unauthorized();

            // Verify NGO approval.

            var approved = await _db.NGOProfiles
                .AsNoTracking()
                .AnyAsync(n =>
                    n.UserId == userId &&
                    n.IsVerified &&
                    n.VerificationStatus == "Approved",
                    cancellationToken);

            if (!approved)
                return Forbid();

            // Verify donation ownership.

            var donation = await _db.Donations
                .AsNoTracking()
                .FirstOrDefaultAsync(d =>
                    d.DonationId == donationId &&
                    d.AcceptedByNgoId == userId,
                    cancellationToken);

            if (donation == null)
                return NotFound();

            var now = DateTime.UtcNow;

            if (donation.Status != "Accepted" ||
                donation.PickupDeadline <= now ||
                (donation.FoodExpiresAt.HasValue &&
                 donation.FoodExpiresAt.Value <= now))
            {
                return BadRequest(new
                {
                    message = "Only accepted, unexpired donations can receive volunteer recommendations."
                });
            }

            var alreadyAssigned =
                await _db.VolunteerAssignments
                    .AsNoTracking()
                    .AnyAsync(a =>
                        a.DonationId == donationId,
                        cancellationToken);

            if (alreadyAssigned)
            {
                return Conflict(new
                {
                    message = "This donation already has a volunteer assignment."
                });
            }

            // Retrieve active, available volunteers.

            var volunteers = await _db.Users
                .AsNoTracking()
                .Where(u =>
                    u.Role == "Volunteer" &&
                    u.IsActive &&
                    u.IsAvailableForPickup)
                .Select(u => new
                {
                    u.UserId,
                    u.FullName,
                    u.VolunteerLatitude,
                    u.VolunteerLongitude,
                    u.VolunteerLocationUpdatedAt
                })
                .ToListAsync(cancellationToken);

            // Aggregate workload and completion history.

            var statistics = await _db.VolunteerAssignments
                .AsNoTracking()
                .GroupBy(a => a.VolunteerId)
                .Select(g => new
                {
                    VolunteerId = g.Key,

                    ActiveAssignments = g.Count(a =>
                        a.Status == "Assigned" ||
                        a.Status == "PickedUp" ||
                        a.Status == "Delivered"),

                    CompletedAssignments = g.Count(a =>
                        a.Status == "Completed"),

                    FailedAssignments = g.Count(a =>
                        a.Status == "Failed")
                })
                .ToListAsync(cancellationToken);

            var statisticsLookup = statistics
                .ToDictionary(s => s.VolunteerId);

            var recommendations =
                new List<VolunteerRecommendation>();

            var locationCutoff = now.AddHours(-24);

            foreach (var volunteer in volunteers)
            {
                cancellationToken
                    .ThrowIfCancellationRequested();

                statisticsLookup.TryGetValue(
                    volunteer.UserId,
                    out var stats);

                var active =
                    stats?.ActiveAssignments ?? 0;

                var completed =
                    stats?.CompletedAssignments ?? 0;

                var failed =
                    stats?.FailedAssignments ?? 0;

                // Ignore stale or invalid GPS coordinates.

                var freshLocation =
                    volunteer.VolunteerLocationUpdatedAt.HasValue &&
                    volunteer.VolunteerLocationUpdatedAt.Value >=
                        locationCutoff &&
                    volunteer.VolunteerLocationUpdatedAt.Value <= now &&
                    volunteer.VolunteerLatitude.HasValue &&
                    volunteer.VolunteerLongitude.HasValue &&
                    IntelligentMatchingService.ValidCoordinates(
                        volunteer.VolunteerLatitude,
                        volunteer.VolunteerLongitude);

                double? distance = null;

                if (freshLocation)
                {
                    distance =
                        _matching.CalculateDistanceKm(
                            donation.PickupLatitude,
                            donation.PickupLongitude,
                            volunteer.VolunteerLatitude,
                            volunteer.VolunteerLongitude);
                }

                var match = _matching.ScoreVolunteer(
                    distance,
                    active,
                    isAvailable: true,
                    completedAssignments: completed,
                    failedAssignments: failed);

                recommendations.Add(
                    new VolunteerRecommendation(
                        volunteer.UserId,
                        volunteer.FullName,
                        true,
                        freshLocation,
                        active,
                        completed,
                        failed,
                        match));
            }

            // Highest score first.
            // Use distance and workload to break ties.

            var ranked = recommendations
                .OrderByDescending(r => r.Match.Score)
                .ThenBy(r =>
                    r.Match.DistanceKm ??
                    double.PositiveInfinity)
                .ThenBy(r => r.ActiveAssignments)
                .ThenBy(r => r.VolunteerId)
                .Take(10)
                .ToList();

            return Ok(new
            {
                donation.DonationId,
                donation.FoodName,
                donation.Quantity,
                donation.Unit,
                donation.UrgencyLevel,
                algorithm = "Weighted rule-based matching",
                locationFreshnessHours = 24,
                generatedAt = DateTime.UtcNow,
                totalEligible = recommendations.Count,
                recommendations = ranked
            });
        }

        public sealed record VolunteerRecommendation(
            int VolunteerId,
            string FullName,
            bool IsAvailableForPickup,
            bool HasFreshLocation,
            int ActiveAssignments,
            int CompletedAssignments,
            int FailedAssignments,
            MatchResult Match
        );

        public sealed record NgoRecommendation(
            int NgoUserId,
            string OrganizationName,
            decimal MaximumCapacity,
            decimal AvailableCapacity,
            string CapacityUnit,
            int ActiveDonations,
            bool CategoryCompatibilityVerified,
            MatchResult Match
        );
    }
}
