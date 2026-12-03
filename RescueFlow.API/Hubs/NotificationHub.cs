using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace RescueFlow.API.Hubs;

[Authorize]
public sealed class NotificationHub : Hub
{
    // Server-to-client notifications only.
    // Clients cannot broadcast messages or
    // subscribe to another user's notifications.
}
