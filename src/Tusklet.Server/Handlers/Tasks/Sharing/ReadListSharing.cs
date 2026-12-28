// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Models.Dto;

namespace Tusklet.Server.Handlers.Tasks.Sharing
{
    internal record ReadListSharing(Guid UserId, Guid ListId) : IRequest<ListSharingDto?>;

    internal class ReadListSharingHandler(TuskletDbContext db, TimeProvider clock) : IRequestHandler<ReadListSharing, ListSharingDto?>
    {
        public Task<ListSharingDto?> Handle(ReadListSharing request, CancellationToken ct)
        {
            DateTime now = clock.GetUtcNow().UtcDateTime;
            return db.TaskLists.AsSplitQuery().Where(list => list.Id == request.ListId && list.OwnerId == request.UserId)
                .Select(list => new ListSharingDto(list.Members.OrderBy(member => member.User.Username)
                    .Select(member => new ListMemberDto
                    {
                        Id = member.UserId,
                        CreatedAt = member.CreatedAt,
                        UpdatedAt = member.UpdatedAt,
                        Username = member.User.Username,
                    }).ToList(),
                    db.TaskListInvitations.Where(invite => invite.TaskListId == list.Id && invite.ExpiresAt > now)
                        .Select(invite => invite.Id).ToList()))
                .SingleOrDefaultAsync(ct);
        }
    }
}
