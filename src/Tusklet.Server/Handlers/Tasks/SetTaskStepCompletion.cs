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
    internal record SetTaskStepCompletion(Guid OwnerId, Guid TaskId, Guid StepId, bool IsCompleted) : IRequest<bool?>;

    internal class SetTaskStepCompletionHandler(TuskletDbContext db, TaskWorkspacePublisher publisher, PushNotifications notifications)
        : IRequestHandler<SetTaskStepCompletion, bool?>
    {
        public async Task<bool?> Handle(SetTaskStepCompletion request, CancellationToken ct)
        {
            NpgsqlRetryingExecutionStrategy strategy = new(db);
            (bool Changed, DateTime? CompletedAt, bool ListsChanged, Guid ListId)? result = await strategy.ExecuteAsync(token => ApplyAsync(request, token), ct);
            if (result is { Changed: true } change)
            {
                if (change.CompletedAt is DateTime completedAt)
                {
                    await notifications.TaskCompletedAsync(request.TaskId, change.ListId, request.OwnerId, completedAt, ct);
                }
                await publisher.PublishListsAsync([change.ListId], change.ListsChanged, ct, change.ListsChanged ? null : request.TaskId);
            }
            return result is { } outcome ? outcome.CompletedAt.HasValue : null;
        }

        private async Task<(bool Changed, DateTime? CompletedAt, bool ListsChanged, Guid ListId)?> ApplyAsync(SetTaskStepCompletion request, CancellationToken ct)
        {
            db.ChangeTracker.Clear();
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            TaskStep? step = await db.StepsFor(request.OwnerId).Include(item => item.TaskItem)
                .SingleOrDefaultAsync(item => item.Id == request.StepId && item.TaskItemId == request.TaskId, ct);
            if (step is null)
            {
                return null;
            }
            if (step.CompletedAt.HasValue == request.IsCompleted)
            {
                return (false, null, false, step.TaskItem.TaskListId);
            }

            step.CompletedAt = request.IsCompleted ? DateTime.UtcNow : null;
            bool taskCompleted = request.IsCompleted && !step.TaskItem.CompletedAt.HasValue
                && !await db.TaskSteps.AnyAsync(item => item.TaskItemId == request.TaskId
                    && item.Id != request.StepId && item.CompletedAt == null, ct);
            DateTime? completedAt = taskCompleted ? step.CompletedAt : null;
            if (completedAt.HasValue)
            {
                step.TaskItem.CompletedAt = completedAt;
                step.TaskItem.CompletedById = request.OwnerId;
            }

            await db.SaveChangesAsync(ct);
            bool listsChanged = taskCompleted && await TaskRecurrenceOccurrences.CreateNextAsync(db, step.TaskItem, ct);
            await transaction.CommitAsync(ct);
            return (true, completedAt, listsChanged, step.TaskItem.TaskListId);
        }
    }
}
