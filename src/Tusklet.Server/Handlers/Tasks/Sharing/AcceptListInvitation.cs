// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Tasks.Sharing
{
    internal record AcceptListInvitation(Guid UserId, string Token) : IRequest<Guid?>;

    internal class AcceptListInvitationHandler(TuskletDbContext db, TimeProvider clock, TaskWorkspacePublisher publisher, ILogger<AcceptListInvitationHandler> logger) : IRequestHandler<AcceptListInvitation, Guid?>
    {
        public async Task<Guid?> Handle(AcceptListInvitation request, CancellationToken ct)
        {
            string hash = InvitationToken.Hash(request.Token);
            DateTime now = clock.GetUtcNow().UtcDateTime;
            IQueryable<TaskListInvitation> invitations = db.TaskListInvitations.Where(invite => invite.TokenHash == hash && invite.ExpiresAt > now);
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(ct);
            TaskListInvitation? invitation = await invitations.SingleOrDefaultAsync(ct);
            if (invitation is null)
            {
                return null;
            }
            Guid id = invitation.TaskListId;
            if (await db.ListsFor(request.UserId).AnyAsync(list => list.Id == id, ct))
            {
                return id;
            }
            db.TaskListInvitations.Remove(invitation);
            try
            {
                await db.SaveChangesAsync(ct);
                db.TaskListMembers.Add(new TaskListMember { TaskListId = id, UserId = request.UserId });
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                logger.LogDebug("The invitation was consumed or revoked concurrently");
                return null;
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException
                { SqlState: PostgresErrorCodes.UniqueViolation, ConstraintName: "IX_task_list_members_user_id_task_list_id" })
            {
                logger.LogDebug("The account joined the same list through a concurrent invitation");
                await transaction.RollbackAsync(ct);
                return id;
            }
            await transaction.CommitAsync(ct);
            await publisher.PublishListsAsync([id], true, ct);
            return id;
        }
    }
}
