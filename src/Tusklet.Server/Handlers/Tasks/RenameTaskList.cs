// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record RenameTaskList(Guid OwnerId, Guid ListId, string Name) : IRequest<bool>;

    internal class RenameTaskListHandler(TuskletDbContext db, TaskWorkspacePublisher publisher)
        : IRequestHandler<RenameTaskList, bool>
    {
        public async Task<bool> Handle(RenameTaskList request, CancellationToken ct)
        {
            TaskList? list = await db.TaskLists.SingleOrDefaultAsync(item => item.OwnerId == request.OwnerId
                && item.Id == request.ListId && item.Id != item.OwnerId, ct);
            if (list is null)
            {
                return false;
            }

            list.Name = request.Name.Trim();
            if (await db.SaveChangesAsync(ct) > 0)
            {
                await publisher.PublishAsync(request.OwnerId, listsChanged: true);
            }
            return true;
        }
    }
}
