// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql.EntityFrameworkCore.PostgreSQL;
using System.Data;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record ReorderTaskList(Guid OwnerId, Guid ListId, Guid TargetId, bool Before) : IRequest<bool>;

    internal class ReorderTaskListHandler(TuskletDbContext db, TaskWorkspacePublisher publisher)
        : IRequestHandler<ReorderTaskList, bool>
    {
        public async Task<bool> Handle(ReorderTaskList request, CancellationToken ct)
        {
            NpgsqlRetryingExecutionStrategy strategy = new(db);
            Guid[]? changed = await strategy.ExecuteAsync(token => SaveOrderAsync(request, token), ct);
            if (changed is null)
            {
                return false;
            }
            if (changed.Length > 0)
            {
                await publisher.PublishListsAsync(changed, true, ct);
            }
            return true;
        }

        private async Task<Guid[]?> SaveOrderAsync(ReorderTaskList request, CancellationToken ct)
        {
            db.ChangeTracker.Clear();
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            List<TaskList> lists = await db.TaskLists.Where(list => list.OwnerId == request.OwnerId)
                .OrderBy(list => list.Position).ThenBy(list => list.Id).ToListAsync(ct);
            TaskList? source = lists.Find(list => list.Id == request.ListId);
            TaskList? target = lists.Find(list => list.Id == request.TargetId);
            if (source is null || target is null)
            {
                return null;
            }
            if (source == target)
            {
                return [];
            }
            lists.Remove(source);
            int index = lists.IndexOf(target);
            lists.Insert(request.Before ? index : index + 1, source);

            List<Guid> changed = [];
            for (int position = 0; position < lists.Count; position++)
            {
                TaskList list = lists[position];
                if (list.Position != position)
                {
                    list.Position = position;
                    changed.Add(list.Id);
                }
            }
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return [..changed];
        }
    }
}
