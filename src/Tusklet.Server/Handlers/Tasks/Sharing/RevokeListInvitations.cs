// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Tasks.Sharing
{
    internal record RevokeListInvitations(Guid UserId, Guid ListId) : IRequest<bool>;

    internal class RevokeListInvitationsHandler(TuskletDbContext db, TaskWorkspacePublisher publisher,
        ILogger<RevokeListInvitationsHandler> logger) : IRequestHandler<RevokeListInvitations, bool>
    {
        public async Task<bool> Handle(RevokeListInvitations request, CancellationToken ct)
        {
            List<TaskListInvitation> invitations = await db.TaskListInvitations.Where(invite => invite.TaskListId == request.ListId
                && invite.TaskList.OwnerId == request.UserId).ToListAsync(ct);
            if (invitations.Count == 0)
            {
                return false;
            }
            db.TaskListInvitations.RemoveRange(invitations);
            await db.SaveListAccessChangesAsync(logger, ct);
            await publisher.PublishAsync(request.UserId, true);
            return true;
        }
    }
}
