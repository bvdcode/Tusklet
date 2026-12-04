// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Tusklet.Server.Handlers.Notifications;

namespace Tusklet.Server.Notifications
{
    internal class PushNotifications(IHttpContextAccessor http, IServiceScopeFactory scopes,
        IHostApplicationLifetime lifetime, ILogger<PushNotifications> logger)
    {
        public Task TaskCompletedAsync(Guid taskId, Guid listId, Guid actorId, DateTime completedAt, CancellationToken ct)
        {
            Guid? deviceId = http.HttpContext is HttpContext context ? PushDeviceCookie.Read(context) : null;
            return SendAsync(new SendTaskCompletionPush(taskId, listId, actorId, completedAt, deviceId), ct);
        }

        public Task SendAsync(IRequest<int> notification, CancellationToken ct)
        {
            if (http.HttpContext is not HttpContext context)
            {
                return DeliverAsync(notification, ct);
            }
            context.Response.OnCompleted(() => DeliverAsync(notification, lifetime.ApplicationStopping));
            return Task.CompletedTask;
        }

        private async Task DeliverAsync(IRequest<int> notification, CancellationToken ct)
        {
            await using AsyncServiceScope scope = scopes.CreateAsyncScope();
            try
            {
                await scope.ServiceProvider.GetRequiredService<IMediator>().Send(notification, ct);
            }
            catch (Exception ex) when (!ct.IsCancellationRequested)
            {
                logger.LogWarning("Push notification failed ({ErrorType})", ex.GetType().Name);
            }
        }
    }
}
