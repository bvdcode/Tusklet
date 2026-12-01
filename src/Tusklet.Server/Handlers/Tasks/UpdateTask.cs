// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Models.Requests;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record UpdateTask(Guid OwnerId, Guid TaskId, UpdateTaskInput Input) : IRequest<bool>;

    internal class UpdateTaskHandler(TuskletDbContext db, TaskWorkspacePublisher publisher) : IRequestHandler<UpdateTask, bool>
    {
        public async Task<bool> Handle(UpdateTask request, CancellationToken ct)
        {
            TaskItem? task = await db.TasksFor(request.OwnerId).SingleOrDefaultAsync(item => item.Id == request.TaskId, ct);
            if (task is null)
            {
                return false;
            }

            Guid previousListId = task.TaskListId;
            UpdateTaskInput input = request.Input;
            if (input.ListId is Guid listId && listId != task.TaskListId)
            {
                if (!await db.TaskLists.AnyAsync(list => list.Id == previousListId && list.OwnerId == request.OwnerId, ct)
                    || !await db.TaskLists.AnyAsync(list => list.Id == listId && list.OwnerId == request.OwnerId, ct))
                {
                    return false;
                }
                int? lastPosition = await db.TaskItems.Where(item => item.TaskListId == listId)
                    .Select(item => (int?)item.Position).MaxAsync(ct);
                task.TaskListId = listId;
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
                task.ReminderEnabled = reminder.At.HasValue;
                if (reminder.At is DateTimeOffset at)
                {
                    task.ReminderAt = at.UtcDateTime;
                    task.ReminderTimeZone = reminder.TimeZone;
                }
            }

            if (await db.SaveChangesAsync(ct) > 0)
            {
                await publisher.PublishListsAsync([previousListId, task.TaskListId], previousListId != task.TaskListId, ct);
            }
            return true;
        }
    }
}
