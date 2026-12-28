// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Models.Dto;

namespace Tusklet.Server.Handlers.Tasks.Sharing
{
    internal record ReadListInvitation(Guid UserId, string Token) : IRequest<InvitedListDto?>;

    internal class ReadListInvitationHandler(TuskletDbContext db, TimeProvider clock) : IRequestHandler<ReadListInvitation, InvitedListDto?>
    {
        public Task<InvitedListDto?> Handle(ReadListInvitation request, CancellationToken ct)
        {
            string hash = InvitationToken.Hash(request.Token);
            DateTime now = clock.GetUtcNow().UtcDateTime;
            return db.TaskListInvitations.Where(invite => invite.TokenHash == hash && invite.ExpiresAt > now)
                .Select(invite => new InvitedListDto
                {
                    Id = invite.TaskListId,
                    CreatedAt = invite.TaskList.CreatedAt,
                    UpdatedAt = invite.TaskList.UpdatedAt,
                    Name = invite.TaskList.Name,
                    Owner = invite.TaskList.Owner.Username,
                    Joined = invite.TaskList.OwnerId == request.UserId || invite.TaskList.Members.Any(member => member.UserId == request.UserId),
                }).SingleOrDefaultAsync(ct);
        }
    }
}
