// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;
using Tusklet.Server.Handlers.Tasks;
using Tusklet.Server.Models;
using Tusklet.Server.Notifications;

namespace Tusklet.Server.Handlers.Notifications
{
    internal record SendTaskCreationPush(Guid TaskId, Guid ListId, Guid ActorId, DateTime CreatedAt, Guid[] Audience) : IRequest<int>;

    internal class SendTaskCreationPushHandler(TuskletDbContext db, PushDelivery delivery) : IRequestHandler<SendTaskCreationPush, int>
    {
        private static readonly TimeSpan Lifetime = TimeSpan.FromDays(1);

        public async Task<int> Handle(SendTaskCreationPush request, CancellationToken ct)
        {
            var task = await (from item in db.TaskItems
                              where item.Id == request.TaskId && item.TaskListId == request.ListId && item.ArchivedAt == null
                              from actor in db.Users.Where(user => user.Id == request.ActorId)
                              select new { item.Title, List = item.TaskList.Name, Actor = actor.Username }).SingleOrDefaultAsync(ct);
            if (task is null)
            {
                return 0;
            }

            IQueryable<Guid> audience = db.ListAudience([request.ListId])
                .Where(id => id != request.ActorId && request.Audience.Contains(id));
            string topic = $"new-{request.TaskId:N}"[..32];
            return await delivery.SendToUsersAsync(audience, UserPreferences.SharedTaskAddedNotifications, language => JsonSerializer.Serialize(new
            {
                type = "taskCreation",
                language,
                taskId = request.TaskId,
                title = task.Title,
                actor = task.Actor,
                list = task.List,
            }), request.CreatedAt, request.CreatedAt + Lifetime, topic, ct);
        }
    }
}
