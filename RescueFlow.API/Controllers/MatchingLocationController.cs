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
    [Route("api/matching-location")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public sealed class MatchingLocationController
        : ControllerBase
    {
        private readonly RescueFlowDbContext _db;

        public MatchingLocationController(
            RescueFlowDbContext db)
        {
            _db = db;
        }

        public sealed record CoordinatesRequest(
            double? Latitude,
            double? Longitude
        );

        public sealed record VolunteerLocationRequest(
            double? Latitude,
            double? Longitude,
            bool IsAvailableForPickup
        );

        private int CurrentUserId()
        {
            return int.TryParse(
                User.FindFirstValue(
                    ClaimTypes.NameIdentifier),
                out var id)
                ? id
                : 0;
        }

        // ==========================================
        // DONOR: UPDATE PICKUP COORDINATES
        // ==========================================

        [Authorize(Roles = "Donor")]
        [HttpPut("donation/{donationId:int}")]
        public async Task<IActionResult> UpdateDonationLocation(
            int donationId,
            [FromBody] CoordinatesRequest request,
            CancellationToken cancellationToken)
        {
            var userId = CurrentUserId();

            if (userId <= 0)
                return Unauthorized();

            if (!IntelligentMatchingService.ValidCoordinates(
                request.Latitude,
                request.Longitude))
            {
                return BadRequest(new
                {
                    message = "Provide valid latitude and longitude together, or clear both."
                });
            }

            var donation = await _db.Donations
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
                    message = "Only available, unexpired donations can have their pickup coordinates updated."
                });
            }

            donation.PickupLatitude = request.Latitude;
            donation.PickupLongitude = request.Longitude;
            donation.UpdatedAt = now;

            try
            {
                await _db.SaveChangesAsync(
                    cancellationToken);
            }
            catch (DbUpdateConcurrencyException)
            {
                return Conflict(new
                {
                    message = "Donation changed. Refresh and try again."
                });
            }

            return Ok(new
            {
                donation.DonationId,
                donation.PickupLatitude,
                donation.PickupLongitude,
                message = "Pickup location updated."
            });
        }

        // ==========================================
        // NGO: VIEW OWN COORDINATES
        // ==========================================

        [Authorize(Roles = "NGO")]
        [HttpGet("ngo")]
        public async Task<IActionResult> GetNgoLocation(
            CancellationToken cancellationToken)
        {
            var userId = CurrentUserId();

            if (userId <= 0)
                return Unauthorized();

            var profile = await _db.NGOProfiles
                .AsNoTracking()
                .Where(n => n.UserId == userId)
                .Select(n => new
                {
                    n.Latitude,
                    n.Longitude,
                    n.VerificationStatus
                })
                .FirstOrDefaultAsync(cancellationToken);

            if (profile == null)
                return NotFound();

            return Ok(profile);
        }

        // ==========================================
        // NGO: UPDATE ORGANIZATION COORDINATES
        // ==========================================

        [Authorize(Roles = "NGO")]
        [HttpPut("ngo")]
        public async Task<IActionResult> UpdateNgoLocation(
            [FromBody] CoordinatesRequest request,
            CancellationToken cancellationToken)
        {
            var userId = CurrentUserId();

            if (userId <= 0)
                return Unauthorized();

            if (!IntelligentMatchingService.ValidCoordinates(
                request.Latitude,
                request.Longitude))
            {
                return BadRequest(new
                {
                    message = "Provide valid latitude and longitude together, or clear both."
                });
            }

            var profile = await _db.NGOProfiles
                .FirstOrDefaultAsync(
                    n => n.UserId == userId,
                    cancellationToken);

            if (profile == null)
                return NotFound();

            profile.Latitude = request.Latitude;
            profile.Longitude = request.Longitude;
            profile.UpdatedAt = DateTime.UtcNow;

            try
            {
                await _db.SaveChangesAsync(
                    cancellationToken);
            }
            catch (DbUpdateConcurrencyException)
            {
                return Conflict(new
                {
                    message = "NGO profile changed. Refresh and try again."
                });
            }

            return Ok(new
            {
                profile.Latitude,
                profile.Longitude,
                message = "NGO location updated."
            });
        }

        // ==========================================
        // VOLUNTEER: VIEW OWN LOCATION
        // ==========================================

        [Authorize(Roles = "Volunteer")]
        [HttpGet("volunteer")]
        public async Task<IActionResult> GetVolunteerLocation(
            CancellationToken cancellationToken)
        {
            var userId = CurrentUserId();

            if (userId <= 0)
                return Unauthorized();

            var volunteer = await _db.Users
                .AsNoTracking()
                .Where(u =>
                    u.UserId == userId &&
                    u.Role == "Volunteer" &&
                    u.IsActive)
                .Select(u => new
                {
                    latitude = u.VolunteerLatitude,
                    longitude = u.VolunteerLongitude,
                    u.IsAvailableForPickup,
                    locationUpdatedAt =
                        u.VolunteerLocationUpdatedAt
                })
                .FirstOrDefaultAsync(cancellationToken);

            if (volunteer == null)
                return NotFound();

            return Ok(volunteer);
        }

        // ==========================================
        // VOLUNTEER: UPDATE OWN LOCATION
        // AND AVAILABILITY
        // ==========================================

        [Authorize(Roles = "Volunteer")]
        [HttpPut("volunteer")]
        public async Task<IActionResult> UpdateVolunteerLocation(
            [FromBody] VolunteerLocationRequest request,
            CancellationToken cancellationToken)
        {
            var userId = CurrentUserId();

            if (userId <= 0)
                return Unauthorized();

            if (!IntelligentMatchingService.ValidCoordinates(
                request.Latitude,
                request.Longitude))
            {
                return BadRequest(new
                {
                    message = "Provide valid latitude and longitude together, or clear both."
                });
            }

            var volunteer = await _db.Users
                .FirstOrDefaultAsync(
                    u => u.UserId == userId &&
                         u.Role == "Volunteer" &&
                         u.IsActive,
                    cancellationToken);

            if (volunteer == null)
                return NotFound();

            var now = DateTime.UtcNow;

            volunteer.IsAvailableForPickup =
                request.IsAvailableForPickup;

            // Remove location when going offline.

            volunteer.VolunteerLatitude =
                request.IsAvailableForPickup
                    ? request.Latitude
                    : null;

            volunteer.VolunteerLongitude =
                request.IsAvailableForPickup
                    ? request.Longitude
                    : null;

            volunteer.VolunteerLocationUpdatedAt =
                volunteer.VolunteerLatitude.HasValue &&
                volunteer.VolunteerLongitude.HasValue
                    ? now
                    : null;

            volunteer.UpdatedAt = now;

            try
            {
                await _db.SaveChangesAsync(
                    cancellationToken);
            }
            catch (DbUpdateConcurrencyException)
            {
                return Conflict(new
                {
                    message = "Volunteer profile changed. Refresh and try again."
                });
            }

            return Ok(new
            {
                latitude = volunteer.VolunteerLatitude,
                longitude = volunteer.VolunteerLongitude,
                volunteer.IsAvailableForPickup,
                locationUpdatedAt =
                    volunteer.VolunteerLocationUpdatedAt,
                message = "Volunteer availability updated."
            });
        }
    }
}
