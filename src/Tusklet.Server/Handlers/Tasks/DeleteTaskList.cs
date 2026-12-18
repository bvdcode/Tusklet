// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql.EntityFrameworkCore.PostgreSQL;
using Tusklet.Server.Realtime;
using Tusklet.Server.Handlers.Tasks.Sharing;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record DeleteTaskList(Guid OwnerId, Guid ListId, Guid? DestinationId) : IRequest<DeleteTaskListResult>;

    internal class DeleteTaskListHandler(TuskletDbContext db, TaskWorkspacePublisher publisher,
        ILogger<DeleteTaskListHandler> logger)
        : IRequestHandler<DeleteTaskList, DeleteTaskListResult>
    {
        public async Task<DeleteTaskListResult> Handle(DeleteTaskList request, CancellationToken ct)
        {
            (DeleteTaskListResult result, Guid[] users) = await new NpgsqlRetryingExecutionStrategy(db)
                .ExecuteAsync(token => DeleteAsync(request, token), ct);
            if (result == DeleteTaskListResult.Deleted)
            {
                await publisher.PublishAsync(users, listsChanged: true);
            }
            return result;
        }

        private async Task<(DeleteTaskListResult Result, Guid[] Users)> DeleteAsync(DeleteTaskList request, CancellationToken ct)
        {
            db.ChangeTracker.Clear();
            IQueryable<TaskList> lists = db.TaskLists.Where(item => item.OwnerId == request.OwnerId);
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(ct);
            TaskList? list = await lists.SingleOrDefaultAsync(item => item.Id == request.ListId, ct);
            if (list is null)
            {
                return (DeleteTaskListResult.NotFound, []);
            }

            IQueryable<TaskItem> tasks = db.TaskItems.Where(item => item.TaskListId == list.Id);
            if (request.DestinationId is Guid destination && destination != list.Id)
            {
                TaskList? targetList = await lists.SingleOrDefaultAsync(item => item.Id == destination, ct);
                if (targetList is null)
                {
                    return (DeleteTaskListResult.NotFound, []);
                }
                int? lastPosition = await db.TaskItems.Where(item => item.TaskListId == destination)
                    .MaxAsync(item => (int?)item.Position, ct);
                int position = lastPosition ?? -1;
                List<TaskItem> moving = await tasks.OrderBy(item => item.Position).ThenBy(item => item.Id).ToListAsync(ct);
                foreach (TaskItem task in moving)
                {
                    task.TaskList = targetList;
                    task.Position = ++position;
                }
                await db.SaveChangesAsync(ct);
            }
            else if (await tasks.AnyAsync(ct))
            {
                return (DeleteTaskListResult.DestinationRequired, []);
            }

            Guid[] affected = request.DestinationId is Guid target ? [list.Id, target] : [list.Id];
            Guid[] users = await publisher.AudienceAsync(affected, ct);
            db.TaskListInvitations.RemoveRange(await db.TaskListInvitations.Where(invite => invite.TaskListId == list.Id).ToListAsync(ct));
            db.TaskMemberReminders.RemoveRange(await db.TaskMemberReminders.Where(reminder => reminder.Member.TaskListId == list.Id).ToListAsync(ct));
            db.TaskListMembers.RemoveRange(await db.TaskListMembers.Where(member => member.TaskListId == list.Id).ToListAsync(ct));
            db.TaskLists.Remove(list);
            await db.SaveListAccessChangesAsync(logger, ct);
            await transaction.CommitAsync(ct);
            return (DeleteTaskListResult.Deleted, users);
        }
    }
}
