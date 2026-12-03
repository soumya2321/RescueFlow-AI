using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RescueFlow.API.Data;
using System.Security.Claims;

namespace RescueFlow.API.Controllers;

[ApiController]
[Route("api/assignment-navigation")]
[Authorize(Roles = "Volunteer")]
public sealed class AssignmentNavigationController : ControllerBase
{
    private readonly RescueFlowDbContext _context;

    public AssignmentNavigationController(
        RescueFlowDbContext context)
    {
        _context = context;
    }

    [HttpGet("{donationId:int}")]
    public async Task<IActionResult> GetNavigation(
        int donationId)
    {
        if (!int.TryParse(
            User.FindFirstValue(ClaimTypes.NameIdentifier),
            out int userId))
        {
            return Unauthorized();
        }

        var assignment = await _context.VolunteerAssignments
            .AsNoTracking()
            .FirstOrDefaultAsync(a =>
                a.DonationId == donationId &&
                a.VolunteerId == userId &&
                (a.Status == "Assigned" ||
                 a.Status == "PickedUp"));

        if (assignment == null)
            return NotFound();

        var donation = await _context.Donations
            .AsNoTracking()
            .FirstOrDefaultAsync(d =>
                d.DonationId == donationId);

        if (donation == null)
            return NotFound();

        var ngo = await _context.NGOProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(n =>
                n.UserId == assignment.AssignedByNgoId);

        if (ngo == null)
            return NotFound();

        return Ok(new
        {
            donationId,
            pickupAddress = donation.PickupAddress,
            deliveryAddress = ngo.Location,
            organizationName = ngo.OrganizationName
        });
    }
}
