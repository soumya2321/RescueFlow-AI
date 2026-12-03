using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RescueFlow.API.Data;
using RescueFlow.API.Models;
using RescueFlow.API.Services;
using System.Security.Claims;

namespace RescueFlow.API.Controllers
{
    [ApiController]
    [Route("api/volunteer-assignments")]
    [Authorize]
    public class VolunteerAssignmentsController : ControllerBase
    {
        private readonly RescueFlowDbContext _context;
        private readonly AssignmentOtpService _otp;

        public VolunteerAssignmentsController(
            RescueFlowDbContext context,
            AssignmentOtpService otp)
        {
            _context = context;
            _otp = otp;
        }

        public sealed class VerifyOtpRequest
        {
            public string? Otp { get; set; }
        }

        public class AssignVolunteerRequest
        {
            public int DonationId { get; set; }
            public int VolunteerId { get; set; }
        }

        private int CurrentUserId()
        {
            return int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier),
                out int userId) && userId > 0 ? userId : 0;
        }

        [HttpPost]
        [Authorize(Roles = "NGO")]
        public async Task<IActionResult> AssignVolunteer(
            [FromBody] AssignVolunteerRequest request)
        {
            int ngoId = CurrentUserId();
            if (ngoId == 0) return Unauthorized();
            if (request.DonationId <= 0 || request.VolunteerId <= 0)
                return BadRequest("Invalid assignment details.");

            var donation = await _context.Donations.FindAsync(request.DonationId);
            if (donation == null) return NotFound("Donation not found.");
            if (donation.AcceptedByNgoId != ngoId) return Forbid();
            if (donation.Status != "Accepted")
                return BadRequest("Donation must be Accepted before assignment.");
            if (donation.PickupDeadline <= DateTime.UtcNow)
                return BadRequest(new
                {
                    message = "The pickup deadline has expired."
                });

            if (donation.FoodExpiresAt.HasValue &&
                donation.FoodExpiresAt.Value <= DateTime.UtcNow)
            {
                return BadRequest(new
                {
                    message = "The food consumption deadline has expired."
                });
            }

            var volunteer = await _context.Users.FindAsync(request.VolunteerId);
            if (volunteer == null || volunteer.Role != "Volunteer" || !volunteer.IsActive)
                return BadRequest("Volunteer not found or inactive.");

            if (!volunteer.IsAvailableForPickup)
                return Conflict(new
                {
                    message = "This volunteer is no longer available for pickup. Refresh recommendations and select another volunteer."
                });

            if (donation.FoodExpiresAt.HasValue &&
                donation.FoodExpiresAt.Value <= DateTime.UtcNow)
                return BadRequest(new
                {
                    message = "The food consumption deadline has expired."
                });

            if (await _context.VolunteerAssignments.AnyAsync(a => a.DonationId == request.DonationId))
                return Conflict("This donation already has an assignment.");

            var assignment = new VolunteerAssignment
            {
                DonationId = request.DonationId,
                VolunteerId = request.VolunteerId,
                AssignedByNgoId = ngoId,
                AssignedAt = DateTime.UtcNow,
                Status = "Assigned"
            };
            _context.VolunteerAssignments.Add(assignment);
            NotificationService.Add(_context, "Volunteer assigned", "A pickup has been assigned for " + donation.FoodName, volunteer.UserId, donation.DonorId);
            donation.Status = "Assigned";
            donation.UpdatedAt = DateTime.UtcNow;

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                return Conflict(new { message = "The donation status has changed. Please refresh and try again." });
            }
            catch (DbUpdateException)
            {
                if (await _context.VolunteerAssignments.AsNoTracking().AnyAsync(a => a.DonationId == request.DonationId))
                    return Conflict(new { message = "This donation already has an assignment." });
                throw;
            }
            return Ok(assignment);
        }

        [HttpGet("donation/{donationId:int}")]
        [Authorize(Roles = "Donor,NGO,Volunteer")]
        public async Task<IActionResult> GetByDonation(int donationId)
        {
            int userId = CurrentUserId();
            if (userId == 0) return Unauthorized();
            var assignment = await _context.VolunteerAssignments.AsNoTracking()
                .FirstOrDefaultAsync(a => a.DonationId == donationId);
            if (assignment == null) return NotFound("Assignment not found.");
            if (User.IsInRole("Volunteer") && assignment.VolunteerId != userId)
                return Forbid();
            if (User.IsInRole("NGO") && assignment.AssignedByNgoId != userId)
                return Forbid();

            if (User.IsInRole("Donor"))
            {
                var ownsDonation = await _context.Donations
                    .AsNoTracking()
                    .AnyAsync(d =>
                        d.DonationId == donationId &&
                        d.DonorId == userId);

                if (!ownsDonation)
                    return Forbid();

                return Ok(new
                {
                    assignment.AssignmentId,
                    assignment.DonationId,
                    assignment.Status,
                    assignment.PickupVerifiedAt,
                    assignment.DeliveryVerifiedAt
                });
            }

            return Ok(assignment);
        }

        [HttpGet("my-assignments")]
        [Authorize(Roles = "Volunteer")]
        public async Task<IActionResult> MyAssignments()
        {
            int volunteerId = CurrentUserId();
            if (volunteerId == 0) return Unauthorized();
            var assignments = await _context.VolunteerAssignments.AsNoTracking()
                .Where(a => a.VolunteerId == volunteerId).ToListAsync();
            return Ok(assignments);
        }

        [HttpPatch("{assignmentId:int}/pickup")]
        [Authorize(Roles = "Volunteer")]
        public Task<IActionResult> ConfirmPickup(
            int assignmentId,
            [FromBody] VerifyOtpRequest request)
        {
            return TransitionAssignment(
                assignmentId,
                "Assigned",
                "PickedUp",
                false,
                request.Otp);
        }

        [HttpPatch("{assignmentId:int}/deliver")]
        [Authorize(Roles = "Volunteer")]
        public Task<IActionResult> ConfirmDelivery(
            int assignmentId,
            [FromBody] VerifyOtpRequest request)
        {
            return TransitionAssignment(
                assignmentId,
                "PickedUp",
                "Delivered",
                false,
                request.Otp);
        }

        [HttpPatch("{assignmentId:int}/complete")]
        [Authorize(Roles = "NGO")]
        public Task<IActionResult> CompleteAssignment(int assignmentId)
        {
            return TransitionAssignment(assignmentId, "Delivered", "Completed", true);
        }

        private async Task<IActionResult> TransitionAssignment(
            int assignmentId,
            string expectedStatus,
            string nextStatus,
            bool ngoAction,
            string? otp = null)
        {
            int userId = CurrentUserId();
            if (userId == 0) return Unauthorized();
            var assignment = await _context.VolunteerAssignments.FindAsync(assignmentId);
            if (assignment == null) return NotFound("Assignment not found.");
            if (ngoAction ? assignment.AssignedByNgoId != userId : assignment.VolunteerId != userId)
                return Forbid();

            var donation = await _context.Donations.FindAsync(assignment.DonationId);
            if (donation == null) return NotFound("Donation not found.");
            if (assignment.Status != expectedStatus || donation.Status != expectedStatus)
                return BadRequest(new { message = $"Donation and assignment must be {expectedStatus} before changing to {nextStatus}." });

            if (!ngoAction)
            {
                var pickup = expectedStatus == "Assigned";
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

                var hash = pickup
                    ? assignment.PickupOtpHash
                    : assignment.DeliveryOtpHash;

                var expiry = pickup
                    ? assignment.PickupOtpExpiresAt
                    : assignment.DeliveryOtpExpiresAt;

                var attempts = pickup
                    ? assignment.PickupOtpAttempts
                    : assignment.DeliveryOtpAttempts;

                var generation = pickup
                    ? assignment.PickupOtpGenerationCount
                    : assignment.DeliveryOtpGenerationCount;

                var verifiedAt = pickup
                    ? assignment.PickupVerifiedAt
                    : assignment.DeliveryVerifiedAt;

                if (verifiedAt.HasValue)
                {
                    return Conflict(new
                    {
                        message = "This verification has already been completed."
                    });
                }

                if (!_otp.IsValidFormat(otp))
                {
                    return BadRequest(new
                    {
                        message = "Enter a valid four-digit OTP."
                    });
                }

                if (string.IsNullOrWhiteSpace(hash) ||
                    !expiry.HasValue)
                {
                    return BadRequest(new
                    {
                        message = "Ask the donor or NGO to generate an OTP."
                    });
                }

                if (expiry.Value <= now)
                {
                    return BadRequest(new
                    {
                        message = "OTP expired. Request a new code."
                    });
                }

                if (attempts >= AssignmentOtpService.MaxAttempts)
                {
                    return StatusCode(429, new
                    {
                        message = "OTP is locked. Request a new code."
                    });
                }

                var purpose = pickup
                    ? "pickup"
                    : "delivery";

                var valid = _otp.Verify(
                    assignmentId,
                    purpose,
                    generation,
                    otp,
                    hash);

                if (!valid)
                {
                    attempts++;

                    if (pickup)
                    {
                        assignment.PickupOtpAttempts = attempts;
                    }
                    else
                    {
                        assignment.DeliveryOtpAttempts = attempts;
                    }

                    assignment.OtpVersion = Guid.NewGuid();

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

                    var remainingAttempts = Math.Max(
                        0,
                        AssignmentOtpService.MaxAttempts - attempts);

                    if (remainingAttempts == 0)
                    {
                        return StatusCode(429, new
                        {
                            message = "OTP locked after three incorrect attempts.",
                            remainingAttempts
                        });
                    }

                    return BadRequest(new
                    {
                        message = "Incorrect OTP.",
                        remainingAttempts
                    });
                }

                // Consume the OTP only as part of the
                // successful status transition.

                if (pickup)
                {
                    assignment.PickupVerifiedAt = now;
                    assignment.PickupOtpHash = null;
                    assignment.PickupOtpExpiresAt = null;
                }
                else
                {
                    assignment.DeliveryVerifiedAt = now;
                    assignment.DeliveryOtpHash = null;
                    assignment.DeliveryOtpExpiresAt = null;
                }
            }

            assignment.OtpVersion = Guid.NewGuid();

            NotificationService.Add(_context, "Rescue status updated", donation.FoodName + " is " + nextStatus + ".", donation.DonorId, ngoAction ? assignment.VolunteerId : assignment.AssignedByNgoId);
            assignment.Status = nextStatus;
            donation.Status = nextStatus;
            donation.UpdatedAt = DateTime.UtcNow;
            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                return Conflict(new { message = "The donation status has changed. Please refresh and try again." });
            }
            return Ok(assignment);
        }
    }
}
