using System.Data;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using RescueFlow.API.Data;
using RescueFlow.API.Hubs;

namespace RescueFlow.API.Services
{
    public sealed class DonationExpirationService
        : BackgroundService
    {
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly IHubContext<NotificationHub> _hub;
        private readonly ILogger<DonationExpirationService> _logger;

        private static readonly TimeSpan Interval =
            TimeSpan.FromSeconds(30);

        public DonationExpirationService(
            IServiceScopeFactory scopeFactory,
            IHubContext<NotificationHub> hub,
            ILogger<DonationExpirationService> logger)
        {
            _scopeFactory = scopeFactory;
            _hub = hub;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(
            CancellationToken stoppingToken)
        {
            _logger.LogInformation(
                "Donation expiration service started.");

            using var timer = new PeriodicTimer(Interval);

            try
            {
                do
                {
                    try
                    {
                        await ExpireDonationsAsync(stoppingToken);
                    }
                    catch (OperationCanceledException)
                        when (stoppingToken.IsCancellationRequested)
                    {
                        break;
                    }
                    catch (Exception ex)
                    {
                        _logger.LogError(
                            ex,
                            "Donation expiration check failed.");
                    }
                }
                while (
                    await timer.WaitForNextTickAsync(stoppingToken));
            }
            catch (OperationCanceledException)
                when (stoppingToken.IsCancellationRequested)
            {
                // Normal application shutdown.
            }
        }

        private async Task ExpireDonationsAsync(
            CancellationToken cancellationToken)
        {
            using var scope = _scopeFactory.CreateScope();

            var db = scope.ServiceProvider
                .GetRequiredService<RescueFlowDbContext>();

            var now = DateTime.UtcNow;

            var donationIds = await db.Donations
                .AsNoTracking()
                .Where(d =>
                    (
                        (d.Status == "Available" ||
                         d.Status == "Accepted" ||
                         d.Status == "Assigned") &&
                        (d.PickupDeadline <= now ||
                         (d.FoodExpiresAt.HasValue &&
                          d.FoodExpiresAt.Value <= now))
                    )
                    ||
                    (
                        d.Status == "PickedUp" &&
                        d.FoodExpiresAt.HasValue &&
                        d.FoodExpiresAt.Value <= now
                    ))
                .OrderBy(d => d.PickupDeadline)
                .Take(100)
                .Select(d => d.DonationId)
                .ToListAsync(cancellationToken);

            foreach (var donationId in donationIds)
            {
                cancellationToken.ThrowIfCancellationRequested();

                try
                {
                    await ExpireOneAsync(
                        donationId,
                        cancellationToken);
                }
                catch (DbUpdateConcurrencyException)
                {
                    _logger.LogInformation(
                        "Donation {DonationId} changed concurrently.",
                        donationId);
                }
                catch (OperationCanceledException)
                    when (cancellationToken.IsCancellationRequested)
                {
                    throw;
                }
                catch (Exception ex)
                {
                    _logger.LogError(
                        ex,
                        "Could not expire donation {DonationId}.",
                        donationId);
                }
            }
        }

        private async Task ExpireOneAsync(
            int donationId,
            CancellationToken cancellationToken)
        {
            using var scope = _scopeFactory.CreateScope();

            var db = scope.ServiceProvider
                .GetRequiredService<RescueFlowDbContext>();

            var recipients = new HashSet<int>();

            await using (
                var transaction =
                    await db.Database.BeginTransactionAsync(
                        IsolationLevel.Serializable,
                        cancellationToken))
            {
                var donation = await db.Donations
                    .FirstOrDefaultAsync(
                        d => d.DonationId == donationId,
                        cancellationToken);

                if (donation == null)
                    return;

                // Recheck status inside the transaction.

                if (donation.Status != "Available" &&
                    donation.Status != "Accepted" &&
                    donation.Status != "Assigned" &&
                    donation.Status != "PickedUp")
                {
                    return;
                }

                var now = DateTime.UtcNow;

                var deadlinePassed =
                    donation.PickupDeadline <= now;

                var foodExpired =
                    donation.FoodExpiresAt.HasValue &&
                    donation.FoodExpiresAt.Value <= now;

                var inTransit =
                    donation.Status == "PickedUp";

                // After pickup, the pickup deadline
                // no longer determines eligibility.

                if (inTransit)
                {
                    if (!foodExpired)
                        return;
                }
                else if (!deadlinePassed && !foodExpired)
                {
                    return;
                }

                var terminalStatus = inTransit
                    ? "Failed"
                    : "Expired";

                var assignment = await db.VolunteerAssignments
                    .FirstOrDefaultAsync(
                        a => a.DonationId == donationId,
                        cancellationToken);

                // Never modify an inconsistent rescue.

                if (inTransit)
                {
                    if (assignment == null ||
                        assignment.Status != "PickedUp")
                    {
                        _logger.LogWarning(
                            "Picked-up donation {DonationId} has an inconsistent assignment.",
                            donationId);

                        return;
                    }
                }
                else
                {
                    if (assignment != null &&
                        assignment.Status != "Assigned" &&
                        assignment.Status != "Expired")
                    {
                        _logger.LogWarning(
                            "Skipping inconsistent donation {DonationId}.",
                            donationId);

                        return;
                    }

                    if (donation.Status == "Assigned" &&
                        assignment == null)
                    {
                        _logger.LogWarning(
                            "Assigned donation {DonationId} has no assignment.",
                            donationId);

                        return;
                    }
                }

                donation.Status = terminalStatus;
                donation.UpdatedAt = now;

                recipients.Add(donation.DonorId);

                if (donation.AcceptedByNgoId.HasValue)
                {
                    recipients.Add(
                        donation.AcceptedByNgoId.Value);
                }

                if (assignment != null)
                {
                    assignment.Status = terminalStatus;

                    // Invalidate outstanding verification codes.

                    assignment.PickupOtpHash = null;
                    assignment.PickupOtpExpiresAt = null;

                    assignment.DeliveryOtpHash = null;
                    assignment.DeliveryOtpExpiresAt = null;

                    assignment.OtpVersion = Guid.NewGuid();

                    recipients.Add(assignment.VolunteerId);
                    recipients.Add(assignment.AssignedByNgoId);
                }

                var reason = foodExpired
                    ? "Food consumption deadline passed."
                    : "Pickup deadline passed.";

                var notificationTitle = inTransit
                    ? "Food safety alert - rescue failed"
                    : "Donation expired";

                var notificationMessage = inTransit
                    ? $"Donation #{donationId} expired during transportation. Do not consume or distribute this food. Contact the assigned NGO for safe disposal instructions."
                    : $"Donation #{donationId} expired. {reason}";

                NotificationService.Add(
                    db,
                    notificationTitle,
                    notificationMessage,
                    recipients.Select(id => (int?)id).ToArray());

                // Persist donation, assignment and notifications
                // together in a single transaction.

                await db.SaveChangesAsync(cancellationToken);

                await transaction.CommitAsync(
                    cancellationToken);
            }

            _logger.LogInformation(
                "Donation {DonationId} automatically closed due to expiration.",
                donationId);

            // Push real-time notification updates only
            // after the database transaction commits.

            try
            {
                var activeRecipients = await db.Users
                    .AsNoTracking()
                    .Where(u =>
                        recipients.Contains(u.UserId) &&
                        u.IsActive)
                    .Select(u => u.UserId)
                    .ToListAsync(cancellationToken);

                if (activeRecipients.Count > 0)
                {
                    using var timeout =
                        CancellationTokenSource
                            .CreateLinkedTokenSource(
                                cancellationToken);

                    timeout.CancelAfter(
                        TimeSpan.FromSeconds(5));

                    await _hub.Clients
                        .Users(activeRecipients
                            .Select(id => id.ToString())
                            .ToList())
                        .SendAsync(
                            "NotificationsChanged",
                            cancellationToken: timeout.Token);
                }
            }
            catch (Exception ex)
                when (!cancellationToken.IsCancellationRequested)
            {
                _logger.LogWarning(
                    ex,
                    "Expiration saved but real-time notification failed.");
            }
        }
    }
}
