using System.Data;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RescueFlow.API.Data;
using RescueFlow.API.Models;

namespace RescueFlow.API.Controllers;

[ApiController]
[Authorize(Roles = "NGO")]
[Route("api/ngo/categories")]
[ResponseCache(
    NoStore = true,
    Location = ResponseCacheLocation.None)]
public sealed class NGOCategoriesController(
    RescueFlowDbContext db) : ControllerBase
{
    private static readonly string[] AllowedCategories =
    [
        "Cooked Food",
        "Raw Vegetables",
        "Bakery Items",
        "Dairy & Beverages",
        "Packaged Dry Goods"
    ];

    public sealed record CategoryRequest(
        string[]? Categories);

    private int CurrentUserId =>
        int.TryParse(
            User.FindFirstValue(
                ClaimTypes.NameIdentifier),
            out var id)
        ? id
        : 0;

    [HttpGet]
    public async Task<IActionResult> Get(
        CancellationToken cancellationToken)
    {
        var userId = CurrentUserId;

        if (userId <= 0)
            return Unauthorized();

        var profile = await db.NGOProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(
                n => n.UserId == userId,
                cancellationToken);

        if (profile == null)
            return NotFound(new
            {
                message = "NGO profile not found."
            });

        var stored = await db.NGOAcceptedCategories
            .AsNoTracking()
            .Where(c =>
                c.NGOProfileId == profile.NGOProfileId &&
                c.IsActive)
            .Select(c => c.FoodCategory)
            .ToListAsync(cancellationToken);

        var selected = AllowedCategories
            .Where(category => stored.Any(value =>
                string.Equals(
                    value.Trim(),
                    category,
                    StringComparison.OrdinalIgnoreCase)))
            .ToArray();

        return Ok(new
        {
            availableCategories = AllowedCategories,
            selectedCategories = selected,
            verificationStatus =
                profile.VerificationStatus
        });
    }

    [HttpPut]
    public async Task<IActionResult> Save(
        CategoryRequest request,
        CancellationToken cancellationToken)
    {
        var userId = CurrentUserId;

        if (userId <= 0)
            return Unauthorized();

        if (request.Categories == null ||
            request.Categories.Length >
                AllowedCategories.Length)
        {
            return BadRequest(new
            {
                message = "Invalid category selection."
            });
        }

        var selected = new HashSet<string>(
            StringComparer.OrdinalIgnoreCase);

        foreach (var category in request.Categories)
        {
            if (string.IsNullOrWhiteSpace(category))
                return BadRequest(new
                {
                    message = "Invalid food category."
                });

            var canonical = AllowedCategories
                .FirstOrDefault(value =>
                    string.Equals(
                        value,
                        category.Trim(),
                        StringComparison.OrdinalIgnoreCase));

            if (canonical == null)
                return BadRequest(new
                {
                    message = "Unsupported food category."
                });

            if (!selected.Add(canonical))
                return BadRequest(new
                {
                    message = "Duplicate food category."
                });
        }

        await using var transaction =
            await db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable,
                cancellationToken);

        var profile = await db.NGOProfiles
            .SingleOrDefaultAsync(
                n => n.UserId == userId,
                cancellationToken);

        if (profile == null)
            return NotFound(new
            {
                message = "NGO profile not found."
            });

        var existing = await db.NGOAcceptedCategories
            .Where(c =>
                c.NGOProfileId == profile.NGOProfileId)
            .ToListAsync(cancellationToken);

        // Preserve existing rows and deactivate
        // categories that are no longer selected.

        foreach (var item in existing)
        {
            item.IsActive =
                selected.Contains(item.FoodCategory.Trim());
        }

        foreach (var category in selected)
        {
            var found = existing.Any(item =>
                string.Equals(
                    item.FoodCategory.Trim(),
                    category,
                    StringComparison.OrdinalIgnoreCase));

            if (!found)
            {
                db.NGOAcceptedCategories.Add(
                    new NGOAcceptedCategory
                    {
                        NGOProfileId =
                            profile.NGOProfileId,

                        FoodCategory = category,
                        IsActive = true
                    });
            }
        }

        try
        {
            await db.SaveChangesAsync(cancellationToken);

            await transaction.CommitAsync(
                cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Conflict(new
            {
                message =
                    "Category settings could not be saved. Refresh and retry."
            });
        }

        return Ok(new
        {
            message =
                "Food category preferences saved.",

            selectedCategories = AllowedCategories
                .Where(selected.Contains)
                .ToArray()
        });
    }
}