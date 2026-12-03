using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RescueFlow.API.Data;

namespace RescueFlow.API.Controllers
{
    [ApiController]
    [Route("api/pickup-opportunities")]
    [Authorize(Roles = "Volunteer")]
    public class PickupOpportunitiesController : ControllerBase
    {
        private readonly RescueFlowDbContext _context;

        public PickupOpportunitiesController(
            RescueFlowDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<IActionResult> GetOpportunities()
        {
            var now = DateTime.UtcNow;

            var opportunities = await _context.Donations
                .AsNoTracking()
                .Where(d =>
                    d.Status == "Accepted" &&
                    d.PickupDeadline > now &&
                    (!d.FoodExpiresAt.HasValue ||
                     d.FoodExpiresAt.Value > now) &&
                    !_context.VolunteerAssignments.Any(a =>
                        a.DonationId == d.DonationId))
                .OrderBy(d => d.PickupDeadline)
                .Select(d => new
                {
                    d.DonationId,
                    d.FoodName,
                    d.FoodCategory,
                    d.Quantity,
                    d.Unit,
                    d.PickupDeadline,
                    d.UrgencyLevel
                })
                .ToListAsync();

            return Ok(opportunities);
        }
    }
}
