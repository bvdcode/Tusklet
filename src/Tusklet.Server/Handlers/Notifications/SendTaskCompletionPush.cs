// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;
using Tusklet.Server.Handlers.Tasks;
using Tusklet.Server.Notifications;

namespace Tusklet.Server.Handlers.Notifications
{
    internal record SendTaskCompletionPush(Guid TaskId, Guid ListId, Guid ActorId, DateTime CompletedAt, Guid? DeviceId) : IRequest<int>;

    internal class SendTaskCompletionPushHandler(TuskletDbContext db, PushDelivery delivery)
        : IRequestHandler<SendTaskCompletionPush, int>
    {
        private static readonly TimeSpan Lifetime = TimeSpan.FromDays(1);

        public async Task<int> Handle(SendTaskCompletionPush request, CancellationToken ct)
        {
            var task = await db.TaskItems.Where(item => item.Id == request.TaskId && item.TaskListId == request.ListId
                && item.CompletedById == request.ActorId && item.CompletedAt == request.CompletedAt)
                .Select(item => new { item.Title, Actor = item.CompletedBy!.Username }).SingleOrDefaultAsync(ct);
            if (task is null)
            {
                return 0;
            }

            IQueryable<Guid> audience = db.ListAudience([request.ListId]);
            var recipients = await db.Users.Where(user => audience.Contains(user.Id))
                .Select(user => new { user.Id, user.Preferences }).ToListAsync(ct);
            Dictionary<Guid, string> payloads = recipients.ToDictionary(user => user.Id, user => JsonSerializer.Serialize(new
            {
                type = "taskCompletion",
                language = user.Preferences?.GetValueOrDefault("language") ?? "auto",
                taskId = request.TaskId,
                title = task.Title,
                actor = task.Actor,
            }));
            string topic = $"done-{request.TaskId:N}"[..32];
            (Guid, Guid)? source = request.DeviceId is Guid id ? (request.ActorId, id) : null;
            return await delivery.SendAsync(payloads, request.CompletedAt, request.CompletedAt + Lifetime, topic, ct, source);
        }
    }
}
