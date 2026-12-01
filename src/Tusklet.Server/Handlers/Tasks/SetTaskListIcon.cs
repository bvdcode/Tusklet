// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record SetTaskListIcon(Guid OwnerId, Guid ListId, TaskListIcon? Icon) : IRequest<bool>;

    internal class SetTaskListIconHandler(TuskletDbContext db, TaskWorkspacePublisher publisher)
        : IRequestHandler<SetTaskListIcon, bool>
    {
        public async Task<bool> Handle(SetTaskListIcon request, CancellationToken ct)
        {
            TaskList? list = await db.TaskLists.SingleOrDefaultAsync(item => item.Id == request.ListId
                && item.OwnerId == request.OwnerId && item.Id != item.OwnerId, ct);
            if (list is null)
            {
                return false;
            }

            list.Icon = request.Icon;
            if (await db.SaveChangesAsync(ct) > 0)
            {
                await publisher.PublishListsAsync([list.Id], true, ct);
            }
            return true;
        }
    }
}
