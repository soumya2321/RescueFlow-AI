using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RescueFlow.API.Data;
using RescueFlow.API.Services;
using System.Security.Claims;

namespace RescueFlow.API.Controllers
{
    [ApiController]
    [Authorize]
    [Route("api/assignment-otp")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public sealed class AssignmentOtpController : ControllerBase
    {
        private readonly RescueFlowDbContext _context;
        private readonly AssignmentOtpService _otp;

        public AssignmentOtpController(
            RescueFlowDbContext context,
            AssignmentOtpService otp)
        {
            _context = context;
            _otp = otp;
        }

        [HttpPost("{assignmentId:int}/pickup")]
        [Authorize(Roles = "Donor")]
        public Task<IActionResult> GeneratePickupOtp(
            int assignmentId)
        {
            return GenerateOtp(assignmentId, true);
        }

        [HttpPost("{assignmentId:int}/delivery")]
        [Authorize(Roles = "NGO")]
        public Task<IActionResult> GenerateDeliveryOtp(
            int assignmentId)
        {
            return GenerateOtp(assignmentId, false);
        }

        private async Task<IActionResult> GenerateOtp(
            int assignmentId,
            bool pickup)
        {
            if (!int.TryParse(
                User.FindFirstValue(ClaimTypes.NameIdentifier),
                out int userId) || userId <= 0)
            {
                return Unauthorized();
            }

            var assignment = await _context.VolunteerAssignments
                .FindAsync(assignmentId);

            if (assignment == null)
                return NotFound();

            var donation = await _context.Donations
                .FindAsync(assignment.DonationId);

            if (donation == null)
                return NotFound();

            // Verify ownership.

            if (pickup && donation.DonorId != userId)
                return Forbid();

            if (!pickup &&
                (assignment.AssignedByNgoId != userId ||
                 donation.AcceptedByNgoId != userId))
            {
                return Forbid();
            }

            if (!pickup)
            {
                var approved = await _context.NGOProfiles
                    .AnyAsync(n =>
                        n.UserId == userId &&
                        n.IsVerified &&
                        n.VerificationStatus == "Approved");

                if (!approved)
                    return Forbid();
            }

            var volunteerActive = await _context.Users
                .AnyAsync(u =>
                    u.UserId == assignment.VolunteerId &&
                    u.Role == "Volunteer" &&
                    u.IsActive);

            if (!volunteerActive)
            {
                return BadRequest(new
                {
                    message = "Assigned volunteer is inactive."
                });
            }

            var expectedStatus = pickup
                ? "Assigned"
                : "PickedUp";

            if (assignment.Status != expectedStatus ||
                donation.Status != expectedStatus)
            {
                return BadRequest(new
                {
                    message = $"Assignment must be {expectedStatus}."
                });
            }

            var now = DateTime.UtcNow;

            if (pickup && donation.PickupDeadline <= now)
            {
                return BadRequest(new
                {
                    message = "Pickup deadline has expired."
                });
            }

            if (donation.FoodExpiresAt.HasValue &&
                donation.FoodExpiresAt.Value <= now)
            {
                return BadRequest(new
                {
                    message = "Food consumption deadline has expired."
                });
            }

            var verifiedAt = pickup
                ? assignment.PickupVerifiedAt
                : assignment.DeliveryVerifiedAt;

            if (verifiedAt.HasValue)
            {
                return Conflict(new
                {
                    message = "This stage has already been verified."
                });
            }

            var generations = pickup
                ? assignment.PickupOtpGenerationCount
                : assignment.DeliveryOtpGenerationCount;

            var existingExpiry = pickup
                ? assignment.PickupOtpExpiresAt
                : assignment.DeliveryOtpExpiresAt;

            // Limit total code generations.

            if (generations >= AssignmentOtpService.MaxGenerations)
            {
                return StatusCode(429, new
                {
                    message = "OTP generation limit reached. Contact the administrator."
                });
            }

            // Enforce a minimum 60-second regeneration interval.

            if (existingExpiry.HasValue &&
                existingExpiry.Value >
                    now.Add(AssignmentOtpService.Validity)
                       .AddSeconds(-60))
            {
                return StatusCode(429, new
                {
                    message = "Wait at least 60 seconds before generating another OTP."
                });
            }

            var otp = _otp.Generate();
            var purpose = pickup ? "pickup" : "delivery";
            var generation = generations + 1;

            var expiresAt = now.Add(
                AssignmentOtpService.Validity);

            var hash = _otp.Hash(
                assignmentId,
                purpose,
                generation,
                otp);

            if (pickup)
            {
                assignment.PickupOtpHash = hash;
                assignment.PickupOtpExpiresAt = expiresAt;
                assignment.PickupOtpAttempts = 0;
                assignment.PickupOtpGenerationCount = generation;
            }
            else
            {
                assignment.DeliveryOtpHash = hash;
                assignment.DeliveryOtpExpiresAt = expiresAt;
                assignment.DeliveryOtpAttempts = 0;
                assignment.DeliveryOtpGenerationCount = generation;
            }

            assignment.OtpVersion = Guid.NewGuid();

            // Never include the OTP in notifications.

            NotificationService.Add(
                _context,
                "Verification code ready",
                pickup
                    ? "Ask the donor for the pickup verification code."
                    : "Ask the NGO for the delivery verification code.",
                assignment.VolunteerId);

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                return Conflict(new
                {
                    message = "Assignment changed. Refresh and try again."
                });
            }

            return Ok(new
            {
                assignmentId,
                purpose,
                otp,
                expiresAt,
                remainingGenerations =
                    AssignmentOtpService.MaxGenerations - generation,
                maxAttempts = AssignmentOtpService.MaxAttempts
            });
        }
    }
}
