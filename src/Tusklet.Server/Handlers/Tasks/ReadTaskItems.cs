// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Models.Dto;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record ReadTaskItems(Guid OwnerId, Guid? ListId, bool? Archived, Guid? TaskId = null,
        string? Search = null, int? Limit = null) : IRequest<List<TaskItemSummaryDto>>;

    internal class ReadTaskItemsHandler(TuskletDbContext db) : IRequestHandler<ReadTaskItems, List<TaskItemSummaryDto>>
    {
        public Task<List<TaskItemSummaryDto>> Handle(ReadTaskItems request, CancellationToken ct)
        {
            IQueryable<TaskItem> tasks = db.TasksFor(request.OwnerId);
            if (request.Archived is bool archived)
            {
                tasks = tasks.Where(task => (task.ArchivedAt != null) == archived);
            }
            if (request.ListId is Guid listId)
            {
                tasks = tasks.Where(task => task.TaskListId == listId);
            }
            if (request.TaskId is Guid taskId)
            {
                tasks = tasks.Where(task => task.Id == taskId);
            }
            if (!string.IsNullOrWhiteSpace(request.Search))
            {
                string search = request.Search.Trim().Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");
                string pattern = $"%{search}%";
                tasks = tasks.Where(task => EF.Functions.ILike(task.Title, pattern, "\\")
                    || (task.Note != null && EF.Functions.ILike(task.Note, pattern, "\\")));
            }

            tasks = tasks.AsSplitQuery().OrderBy(task => task.TaskList.OwnerId != request.OwnerId).ThenBy(task => task.TaskList.Position).ThenBy(task => task.TaskListId)
                .ThenBy(task => task.Position).ThenBy(task => task.Id);
            if (request.Limit is int limit)
            {
                tasks = tasks.Take(limit);
            }

            return tasks.SelectMany(task => task.MemberReminders.Where(reminder => reminder.Member.UserId == request.OwnerId)
                .DefaultIfEmpty(), (task, reminder) => new TaskItemSummaryDto
                {
                    Id = task.Id,
                    CreatedAt = task.CreatedAt,
                    UpdatedAt = task.UpdatedAt,
                    ListId = task.TaskListId,
                    Title = task.Title,
                    Note = task.Note,
                    DueDate = task.DueDate,
                    CompletedAt = task.CompletedAt,
                    CompletedBy = task.CompletedBy == null ? null : task.CompletedBy.Username,
                    ArchivedAt = task.ArchivedAt,
                    Progress = task.Progress,
                    StartsAt = task.StartsAt,
                    StartTimeZone = task.StartTimeZone,
                    ReminderAt = task.TaskList.OwnerId == request.OwnerId ? task.ReminderAt : reminder == null ? null : reminder.At,
                    ReminderTimeZone = task.TaskList.OwnerId == request.OwnerId ? task.ReminderTimeZone : reminder == null ? null : reminder.TimeZone,
                    ReminderEnabled = task.TaskList.OwnerId == request.OwnerId
                        ? task.ReminderDeliveredAt == null ? task.ReminderEnabled : false
                        : reminder == null ? null : reminder.Enabled && reminder.DeliveredAt == null,
                    Recurrence = task.Recurrence,
                    Links = task.Links.OrderBy(link => link.Id).Select(link => new TaskLinkDto
                    {
                        Id = link.Id,
                        CreatedAt = link.CreatedAt,
                        UpdatedAt = link.UpdatedAt,
                        Url = link.Url,
                        DisplayName = link.DisplayName,
                        ApplicationName = link.ApplicationName,
                        ExternalId = link.ExternalId,
                    }).ToList(),
                    Attachments = db.TaskAttachments.Where(file => file.TaskItemId == task.Id)
                        .OrderBy(file => file.FileName).ThenBy(file => file.Id)
                        .Select(file => new TaskAttachmentDto
                        {
                            Id = file.Id,
                            CreatedAt = file.CreatedAt,
                            UpdatedAt = file.UpdatedAt,
                            FileName = file.FileName,
                        }).ToList(),
                    Steps = db.TaskSteps.Where(step => step.TaskItemId == task.Id)
                        .OrderBy(step => step.Position).ThenBy(step => step.CreatedAt).ThenBy(step => step.Id)
                        .Select(step => new TaskStepDto
                        {
                            Id = step.Id,
                            CreatedAt = step.CreatedAt,
                            UpdatedAt = step.UpdatedAt,
                            Title = step.Title,
                            IsCompleted = step.CompletedAt.HasValue,
                        }).ToList(),
                    IsImportant = task.Priority == TaskPriority.High,
                    IsCompleted = task.CompletedAt.HasValue,
                }).ToListAsync(ct);
        }
    }
}
