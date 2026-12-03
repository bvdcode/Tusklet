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
    internal record SetTaskStepCompletion(Guid OwnerId, Guid TaskId, Guid StepId, bool IsCompleted) : IRequest<bool?>;

    internal class SetTaskStepCompletionHandler(TuskletDbContext db, TaskWorkspacePublisher publisher) : IRequestHandler<SetTaskStepCompletion, bool?>
    {
        public async Task<bool?> Handle(SetTaskStepCompletion request, CancellationToken ct)
        {
            NpgsqlRetryingExecutionStrategy strategy = new(db);
            (bool Changed, bool TaskCompleted, bool ListsChanged, Guid ListId)? result = await strategy.ExecuteAsync(token => ApplyAsync(request, token), ct);
            if (result is { Changed: true } change)
            {
                await publisher.PublishListsAsync([change.ListId], change.ListsChanged, ct);
            }
            return result?.TaskCompleted;
        }

        private async Task<(bool Changed, bool TaskCompleted, bool ListsChanged, Guid ListId)?> ApplyAsync(SetTaskStepCompletion request, CancellationToken ct)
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
                return (false, false, false, step.TaskItem.TaskListId);
            }

            step.CompletedAt = request.IsCompleted ? DateTime.UtcNow : null;
            bool taskCompleted = request.IsCompleted && !step.TaskItem.CompletedAt.HasValue
                && !await db.TaskSteps.AnyAsync(item => item.TaskItemId == request.TaskId
                    && item.Id != request.StepId && item.CompletedAt == null, ct);
            if (taskCompleted)
            {
                step.TaskItem.CompletedAt = step.CompletedAt;
            }

            await db.SaveChangesAsync(ct);
            bool listsChanged = taskCompleted && await TaskRecurrenceOccurrences.CreateNextAsync(db, step.TaskItem, ct);
            await transaction.CommitAsync(ct);
            return (true, taskCompleted, listsChanged, step.TaskItem.TaskListId);
        }
    }
}
