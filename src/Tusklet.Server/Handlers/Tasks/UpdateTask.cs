// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql.EntityFrameworkCore.PostgreSQL;
using System.Data;
using Tusklet.Server.Models.Requests;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record UpdateTask(Guid OwnerId, Guid TaskId, UpdateTaskInput Input) : IRequest<UpdateTaskResult>;

    internal class UpdateTaskHandler(TuskletDbContext db, TaskWorkspacePublisher publisher) : IRequestHandler<UpdateTask, UpdateTaskResult>
    {
        public async Task<UpdateTaskResult> Handle(UpdateTask request, CancellationToken ct)
        {
            (UpdateTaskResult Status, Guid PreviousListId, Guid ListId, bool Changed) result = request.Input.ListId.HasValue || request.Input.Reminder is not null
                ? await new NpgsqlRetryingExecutionStrategy(db).ExecuteAsync(token => SaveInTransactionAsync(request, token), ct)
                : await SaveAsync(request, ct);
            if (result is { Changed: true })
            {
                bool moved = result.PreviousListId != result.ListId;
                Guid? changedTaskId = moved || request.Input.IsArchived.HasValue ? null : request.TaskId;
                await publisher.PublishListsAsync([result.PreviousListId, result.ListId], moved, ct, changedTaskId);
            }
            return result.Status;
        }

        private async Task<(UpdateTaskResult Status, Guid PreviousListId, Guid ListId, bool Changed)> SaveInTransactionAsync(UpdateTask request, CancellationToken ct)
        {
            db.ChangeTracker.Clear();
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            (UpdateTaskResult Status, Guid PreviousListId, Guid ListId, bool Changed) result = await SaveAsync(request, ct);
            if (result.Status == UpdateTaskResult.Updated)
            {
                await transaction.CommitAsync(ct);
            }
            return result;
        }

        private async Task<(UpdateTaskResult Status, Guid PreviousListId, Guid ListId, bool Changed)> SaveAsync(UpdateTask request, CancellationToken ct)
        {
            TaskItem? task = await db.TasksFor(request.OwnerId).SingleOrDefaultAsync(item => item.Id == request.TaskId, ct);
            if (task is null)
            {
                return (UpdateTaskResult.NotFound, default, default, false);
            }
            if (request.Input.ExpectedListId is Guid sourceId && task.TaskListId != sourceId)
            {
                return (UpdateTaskResult.ListChanged, default, default, false);
            }

            Guid previousListId = task.TaskListId;
            UpdateTaskInput input = request.Input;
            if (input.ListId is Guid listId && listId != task.TaskListId)
            {
                if (!await db.TaskLists.AnyAsync(list => list.Id == previousListId && list.OwnerId == request.OwnerId, ct))
                {
                    return (UpdateTaskResult.NotFound, default, default, false);
                }
                TaskList? destination = await db.TaskLists.SingleOrDefaultAsync(list => list.Id == listId && list.OwnerId == request.OwnerId, ct);
                if (destination is null)
                {
                    return (UpdateTaskResult.NotFound, default, default, false);
                }
                int? lastPosition = await db.TaskItems.Where(item => item.TaskListId == listId)
                    .Select(item => (int?)item.Position).MaxAsync(ct);
                db.TaskMemberReminders.RemoveRange(await db.TaskMemberReminders.Where(item => item.TaskItemId == task.Id).ToListAsync(ct));
                task.TaskList = destination;
                task.Position = (lastPosition ?? -1) + 1;
            }
            if (input.Title is not null)
            {
                task.Title = input.Title.Trim();
            }
            if (input.HasNote)
            {
                string? note = input.Note?.Trim();
                task.Note = string.IsNullOrEmpty(note) ? null : note;
            }
            if (input.HasDueDate)
            {
                task.DueDate = input.DueDate;
            }
            if (input.IsImportant is bool important && important != (task.Priority == TaskPriority.High))
            {
                task.Priority = important ? TaskPriority.High : TaskPriority.Normal;
            }
            if (input.IsArchived is bool archived && archived != task.ArchivedAt.HasValue)
            {
                task.ArchivedAt = archived ? DateTime.UtcNow : null;
            }
            if (input.Reminder is TaskReminderInput reminder)
            {
                if (reminder.At.HasValue && (task.CompletedAt.HasValue || task.ArchivedAt.HasValue))
                {
                    return (UpdateTaskResult.Inactive, default, default, false);
                }
                await SetReminderAsync(task, request.OwnerId, reminder, ct);
            }

            bool changed = await db.SaveChangesAsync(ct) > 0;
            return (UpdateTaskResult.Updated, previousListId, task.TaskListId, changed);
        }

        private async Task SetReminderAsync(TaskItem task, Guid userId, TaskReminderInput input, CancellationToken ct)
        {
            Guid? memberId = await db.TaskListMembers.Where(member => member.TaskListId == task.TaskListId && member.UserId == userId)
                .Select(member => (Guid?)member.Id).SingleOrDefaultAsync(ct);
            if (memberId is null)
            {
                task.ReminderEnabled = input.At.HasValue;
                task.ReminderDeliveredAt = null;
                if (input.At is DateTimeOffset at)
                {
                    task.ReminderAt = at.UtcDateTime;
                    task.ReminderTimeZone = input.TimeZone;
                }
                return;
            }

            TaskMemberReminder? reminder = await db.TaskMemberReminders
                .SingleOrDefaultAsync(item => item.TaskItemId == task.Id && item.MemberId == memberId, ct);
            if (reminder is null)
            {
                if (!input.At.HasValue)
                {
                    return;
                }
                reminder = new TaskMemberReminder { TaskItemId = task.Id, MemberId = memberId.Value };
                db.TaskMemberReminders.Add(reminder);
            }
            reminder.Enabled = input.At.HasValue;
            reminder.DeliveredAt = null;
            if (input.At is DateTimeOffset scheduled)
            {
                reminder.At = scheduled.UtcDateTime;
                reminder.TimeZone = input.TimeZone!;
            }
        }
    }
}
