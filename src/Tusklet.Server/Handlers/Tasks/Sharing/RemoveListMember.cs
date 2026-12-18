// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Tasks.Sharing
{
    internal record RemoveListMember(Guid UserId, Guid ListId, Guid MemberId) : IRequest<bool>;

    internal class RemoveListMemberHandler(TuskletDbContext db, TaskWorkspacePublisher publisher,
        ILogger<RemoveListMemberHandler> logger) : IRequestHandler<RemoveListMember, bool>
    {
        public async Task<bool> Handle(RemoveListMember request, CancellationToken ct)
        {
            TaskListMember? membership = await db.TaskListMembers.SingleOrDefaultAsync(member => member.TaskListId == request.ListId
                && member.UserId == request.MemberId && (member.TaskList.OwnerId == request.UserId || member.UserId == request.UserId), ct);
            if (membership is null)
            {
                return false;
            }
            db.TaskMemberReminders.RemoveRange(await db.TaskMemberReminders.Where(reminder => reminder.MemberId == membership.Id).ToListAsync(ct));
            db.TaskListMembers.Remove(membership);
            await db.SaveListAccessChangesAsync(logger, ct);
            Guid[] remaining = await publisher.AudienceAsync([request.ListId], ct);
            await publisher.PublishAsync([.. remaining, request.MemberId], true);
            return true;
        }
    }
}
