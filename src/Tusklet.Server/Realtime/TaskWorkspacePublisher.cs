// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace Tusklet.Server.Realtime
{
    internal class TaskWorkspacePublisher(IHubContext<TaskWorkspaceHub, ITaskWorkspaceClient> hub, IHttpContextAccessor http, TuskletDbContext db)
    {
        private const string OriginHeader = "X-Tusklet-Connection-Id";

        public Task<Guid[]> AudienceAsync(Guid[] listIds, CancellationToken ct) =>
            db.TaskLists.Where(list => listIds.Contains(list.Id)).Select(list => list.OwnerId)
                .Union(db.TaskListMembers.Where(member => listIds.Contains(member.TaskListId)).Select(member => member.UserId))
                .ToArrayAsync(ct);

        public async Task PublishListsAsync(Guid[] listIds, bool listsChanged, CancellationToken ct)
        {
            await PublishAsync(await AudienceAsync(listIds, ct), listsChanged);
        }

        public Task PublishAsync(Guid userId, bool listsChanged) => PublishAsync([userId], listsChanged);

        public Task PublishAsync(Guid[] users, bool listsChanged)
        {
            string? origin = http.HttpContext?.Request.Headers[OriginHeader].ToString();
            return hub.Clients.Users(users.Select(id => id.ToString())).WorkspaceChanged(listsChanged,
                origin is { Length: > 0 and <= 128 } ? origin : null);
        }
    }
}
