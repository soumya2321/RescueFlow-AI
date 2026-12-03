using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using RescueFlow.API.Data;
using RescueFlow.API.Hubs;
using RescueFlow.API.Models;

namespace RescueFlow.API.Services;

public sealed class NotificationPushMiddleware
{
    private readonly RequestDelegate _next;

    public NotificationPushMiddleware(
        RequestDelegate next)
    {
        _next = next;
    }

    public async Task InvokeAsync(
        HttpContext context,
        RescueFlowDbContext db,
        IHubContext<NotificationHub> hub,
        ILogger<NotificationPushMiddleware> logger)
    {
        if (!context.Request.Path.StartsWithSegments("/api") ||
            context.Request.Path.StartsWithSegments("/api/hubs") ||
            HttpMethods.IsGet(context.Request.Method))
        {
            await _next(context);
            return;
        }

        var recipients = new HashSet<int>();

        void CaptureRecipients(
            object? sender,
            SavingChangesEventArgs args)
        {
            foreach (var entry in db.ChangeTracker
                .Entries<Notification>()
                .Where(e => e.State == EntityState.Added))
            {
                recipients.Add(entry.Entity.UserId);
            }
        }

        db.SavingChanges += CaptureRecipients;

        try
        {
            // Existing controllers and transaction
            // middleware finish before publishing.
            await _next(context);
        }
        finally
        {
            db.SavingChanges -= CaptureRecipients;
        }

        if (context.Response.StatusCode >= 400 ||
            recipients.Count == 0)
        {
            return;
        }

        try
        {
            var activeRecipients = await db.Users
                .AsNoTracking()
                .Where(u => recipients.Contains(u.UserId)
                    && u.IsActive)
                .Select(u => u.UserId)
                .ToListAsync();

            if (activeRecipients.Count == 0)
                return;

            using var timeout = new CancellationTokenSource(
                TimeSpan.FromSeconds(5));

            await hub.Clients
                .Users(activeRecipients
                    .Select(id => id.ToString())
                    .ToList())
                .SendAsync(
                    "NotificationsChanged",
                    cancellationToken: timeout.Token);
        }
        catch (Exception ex)
        {
            // A failed push must not undo a successful
            // donation or assignment operation.
            logger.LogWarning(
                ex,
                "Real-time notification refresh failed.");
        }
    }
}
