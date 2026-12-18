// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql.EntityFrameworkCore.PostgreSQL;
using System.Data;
using Tusklet.Server.Notifications;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record SetTaskCompletion(Guid OwnerId, Guid TaskId, bool IsCompleted) : IRequest<bool>;

    internal class SetTaskCompletionHandler(TuskletDbContext db, TaskWorkspacePublisher publisher, PushNotifications notifications)
        : IRequestHandler<SetTaskCompletion, bool>
    {
        public async Task<bool> Handle(SetTaskCompletion request, CancellationToken ct)
        {
            NpgsqlRetryingExecutionStrategy strategy = new(db);
            (bool Changed, bool ListsChanged, Guid ListId, DateTime? CompletedAt)? result = await strategy.ExecuteAsync(token => ApplyAsync(request, token), ct);
            if (result is { Changed: true } change)
            {
                if (change.CompletedAt is DateTime completedAt)
                {
                    await notifications.TaskCompletedAsync(request.TaskId, change.ListId, request.OwnerId, completedAt, ct);
                }
                await publisher.PublishListsAsync([change.ListId], change.ListsChanged, ct, change.ListsChanged ? null : request.TaskId);
            }
            return result.HasValue;
        }

        private async Task<(bool Changed, bool ListsChanged, Guid ListId, DateTime? CompletedAt)?> ApplyAsync(SetTaskCompletion request, CancellationToken ct)
        {
            db.ChangeTracker.Clear();
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            TaskItem? task = await db.TasksFor(request.OwnerId).SingleOrDefaultAsync(item => item.Id == request.TaskId, ct);
            if (task is null)
            {
                return null;
            }
            if (task.CompletedAt.HasValue == request.IsCompleted)
            {
                return (false, false, task.TaskListId, null);
            }

            task.CompletedAt = request.IsCompleted ? DateTime.UtcNow : null;
            task.CompletedById = request.IsCompleted ? request.OwnerId : null;
            await db.SaveChangesAsync(ct);
            bool listsChanged = request.IsCompleted
                ? await TaskRecurrenceOccurrences.CreateNextAsync(db, task, ct)
                : await TaskRecurrenceOccurrences.RemoveUnchangedNextAsync(db, task, ct);
            await transaction.CommitAsync(ct);
            return (true, listsChanged, task.TaskListId, task.CompletedAt);
        }
    }
}
