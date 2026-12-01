// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record SetTaskListColor(Guid OwnerId, Guid ListId, int? Color) : IRequest<bool>;

    internal class SetTaskListColorHandler(TuskletDbContext db, TaskWorkspacePublisher publisher)
        : IRequestHandler<SetTaskListColor, bool>
    {
        public async Task<bool> Handle(SetTaskListColor request, CancellationToken ct)
        {
            TaskList? list = await db.TaskLists.SingleOrDefaultAsync(item => item.Id == request.ListId
                && item.OwnerId == request.OwnerId && item.Id != item.OwnerId, ct);
            if (list is null)
            {
                return false;
            }

            list.Color = request.Color;
            if (await db.SaveChangesAsync(ct) > 0)
            {
                await publisher.PublishListsAsync([list.Id], true, ct);
            }
            return true;
        }
    }
}
