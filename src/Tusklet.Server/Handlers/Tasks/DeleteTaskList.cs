// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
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
            IQueryable<TaskList> lists = db.TaskLists.Where(item => item.OwnerId == request.OwnerId);
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(ct);
            TaskList? list = await lists.SingleOrDefaultAsync(item => item.Id == request.ListId && item.Id != item.OwnerId, ct);
            if (list is null)
            {
                return DeleteTaskListResult.NotFound;
            }

            IQueryable<TaskItem> tasks = db.TaskItems.Where(item => item.TaskListId == list.Id);
            if (request.DestinationId is Guid destination && destination != list.Id)
            {
                if (!await lists.AnyAsync(item => item.Id == destination, ct))
                {
                    return DeleteTaskListResult.NotFound;
                }
                int? lastPosition = await db.TaskItems.Where(item => item.TaskListId == destination)
                    .MaxAsync(item => (int?)item.Position, ct);
                int position = lastPosition ?? -1;
                List<TaskItem> moving = await tasks.OrderBy(item => item.Position).ThenBy(item => item.Id).ToListAsync(ct);
                foreach (TaskItem task in moving)
                {
                    task.TaskListId = destination;
                    task.Position = ++position;
                }
                await db.SaveChangesAsync(ct);
            }
            else if (await tasks.AnyAsync(ct))
            {
                return DeleteTaskListResult.DestinationRequired;
            }

            Guid[] affected = request.DestinationId is Guid target ? [list.Id, target] : [list.Id];
            Guid[] users = await publisher.AudienceAsync(affected, ct);
            db.TaskListInvitations.RemoveRange(await db.TaskListInvitations.Where(invite => invite.TaskListId == list.Id).ToListAsync(ct));
            db.TaskListMembers.RemoveRange(await db.TaskListMembers.Where(member => member.TaskListId == list.Id).ToListAsync(ct));
            db.TaskLists.Remove(list);
            await db.SaveListAccessChangesAsync(logger, ct);
            await transaction.CommitAsync(ct);
            await publisher.PublishAsync(users, listsChanged: true);
            return DeleteTaskListResult.Deleted;
        }
    }
}
