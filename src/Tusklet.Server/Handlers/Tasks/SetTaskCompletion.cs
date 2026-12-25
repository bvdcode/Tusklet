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
using TaskCompletionChange = (System.Guid ListId, bool Changed, bool OccurrencesChanged, System.DateTime? CompletedAt, bool Reopened);

namespace Tusklet.Server.Handlers.Tasks
{
    internal record SetTaskCompletion(Guid OwnerId, Guid TaskId, bool IsCompleted) : IRequest<bool>;

    internal class SetTaskCompletionHandler(TuskletDbContext db, TaskWorkspacePublisher publisher, PushNotifications notifications)
        : IRequestHandler<SetTaskCompletion, bool>, IRequestHandler<SetTaskStepCompletion, (bool TaskCompleted, bool TaskReopened)?>
    {
        public async Task<bool> Handle(SetTaskCompletion request, CancellationToken ct)
        {
            return (await ChangeAsync(request.OwnerId, request.TaskId, null, request.IsCompleted, ct)).HasValue;
        }

        public async Task<(bool TaskCompleted, bool TaskReopened)?> Handle(SetTaskStepCompletion request, CancellationToken ct)
        {
            TaskCompletionChange? result = await ChangeAsync(request.OwnerId, request.TaskId, request.StepId, request.IsCompleted, ct);
            return result is { } change ? (change.CompletedAt.HasValue, change.Reopened) : null;
        }

        private async Task<TaskCompletionChange?> ChangeAsync(
            Guid userId, Guid taskId, Guid? stepId, bool completed, CancellationToken ct)
        {
            NpgsqlRetryingExecutionStrategy strategy = new(db);
            TaskCompletionChange? result = await strategy.ExecuteAsync(token => ApplyAsync(userId, taskId, stepId, completed, token), ct);
            if (result is { Changed: true } change)
            {
                if (change.CompletedAt is DateTime completedAt)
                {
                    await notifications.TaskCompletedAsync(taskId, change.ListId, userId, completedAt, ct);
                }
                bool taskChanged = change.CompletedAt.HasValue || change.Reopened;
                await publisher.PublishListsAsync([change.ListId], taskChanged, ct, change.OccurrencesChanged ? null : taskId);
            }
            return result;
        }

        private async Task<TaskCompletionChange?> ApplyAsync(
            Guid userId, Guid taskId, Guid? stepId, bool completed, CancellationToken ct)
        {
            db.ChangeTracker.Clear();
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            TaskStep? step = null;
            TaskItem? task;
            if (stepId is Guid id)
            {
                step = await db.StepsFor(userId).Include(item => item.TaskItem)
                    .SingleOrDefaultAsync(item => item.Id == id && item.TaskItemId == taskId, ct);
                task = step?.TaskItem;
            }
            else
            {
                task = await db.TasksFor(userId).SingleOrDefaultAsync(item => item.Id == taskId, ct);
            }
            if (task is null)
            {
                return null;
            }

            bool alreadyCompleted = step is null ? task.CompletedAt.HasValue : step.CompletedAt.HasValue;
            if (alreadyCompleted == completed)
            {
                return (task.TaskListId, false, false, null, false);
            }

            DateTime? completedAt = completed ? DateTime.UtcNow : null;
            bool taskChanged = true;
            if (step is not null)
            {
                step.CompletedAt = completedAt;
                taskChanged = task.CompletedAt.HasValue != completed && !await db.TaskSteps.AnyAsync(item =>
                    item.TaskItemId == taskId && item.Id != step.Id && item.CompletedAt == null, ct);
            }
            if (taskChanged)
            {
                task.CompletedAt = completedAt;
                task.CompletedById = completed ? userId : null;
            }

            await db.SaveChangesAsync(ct);
            bool occurrencesChanged = taskChanged && (completed
                ? await TaskRecurrenceOccurrences.CreateNextAsync(db, task, ct)
                : await TaskRecurrenceOccurrences.RemoveUnchangedNextAsync(db, task, ct));
            await transaction.CommitAsync(ct);
            return (task.TaskListId, true, occurrencesChanged, taskChanged ? completedAt : null, taskChanged && !completed);
        }
    }
}
