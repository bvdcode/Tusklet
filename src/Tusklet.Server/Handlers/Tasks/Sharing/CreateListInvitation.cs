// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Models.Dto;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Tasks.Sharing
{
    internal record CreateListInvitation(Guid UserId, Guid ListId) : IRequest<CreatedInvitationDto?>;

    internal class CreateListInvitationHandler(TuskletDbContext db, TimeProvider clock, TaskWorkspacePublisher publisher,
        ILogger<CreateListInvitationHandler> logger) : IRequestHandler<CreateListInvitation, CreatedInvitationDto?>
    {
        private static readonly TimeSpan Lifetime = TimeSpan.FromDays(7);

        public async Task<CreatedInvitationDto?> Handle(CreateListInvitation request, CancellationToken ct)
        {
            if (!await db.TaskLists.AnyAsync(list => list.Id == request.ListId && list.OwnerId == request.UserId, ct))
            {
                return null;
            }
            DateTime now = clock.GetUtcNow().UtcDateTime;
            db.TaskListInvitations.RemoveRange(await db.TaskListInvitations.Where(invite => invite.TaskListId == request.ListId && invite.ExpiresAt <= now)
                .ToListAsync(ct));
            string token = InvitationToken.Create();
            TaskListInvitation invitation = new()
            {
                TaskListId = request.ListId,
                TokenHash = InvitationToken.Hash(token),
                ExpiresAt = now + Lifetime,
            };
            db.TaskListInvitations.Add(invitation);
            await db.SaveListAccessChangesAsync(logger, ct);
            await publisher.PublishAsync(request.UserId, true);
            return new CreatedInvitationDto
            {
                Id = invitation.Id,
                CreatedAt = invitation.CreatedAt,
                UpdatedAt = invitation.UpdatedAt,
                Token = token,
            };
        }
    }
}
