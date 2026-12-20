// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.EntityFrameworkCore.Abstractions;
using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Tusklet.Server.Models;
using Tusklet.Server.Models.Dto;
using Tusklet.Server.Realtime;
using Tusklet.Server.Services;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record ImportMicrosoftTodo(Guid OwnerId, Stream Archive, bool Preview) : IRequest<TaskImportReport>;

    internal class ImportMicrosoftTodoHandler(TuskletDbContext db, ILogger<ImportMicrosoftTodoHandler> logger, TaskWorkspacePublisher publisher)
        : IRequestHandler<ImportMicrosoftTodo, TaskImportReport>
    {
        public async Task<TaskImportReport> Handle(ImportMicrosoftTodo request, CancellationToken ct)
        {
            TaskImportBatch batch = await MicrosoftTodoArchive.ReadAsync(request.Archive, request.OwnerId, ct);
            try
            {
                return await ApplyAsync(batch, request.OwnerId, request.Preview, ct);
            }
            catch (DbUpdateException exception) when (exception.InnerException is PostgresException
                { SqlState: PostgresErrorCodes.UniqueViolation })
            {
                logger.LogInformation("Rechecking the task import after a concurrent insert");
                db.ChangeTracker.Clear();
                request.Archive.Position = 0;
                batch = await MicrosoftTodoArchive.ReadAsync(request.Archive, request.OwnerId, ct);
                return await ApplyAsync(batch, request.OwnerId, request.Preview, ct);
            }
        }

        private async Task<TaskImportReport> ApplyAsync(TaskImportBatch batch, Guid ownerId, bool preview, CancellationToken ct)
        {
            IQueryable<TaskList> ownedLists = db.TaskLists.Where(item => item.OwnerId == ownerId);
            Guid[] sourceIds = [.. batch.Tasks.Select(item => item.Id)];
            HashSet<Guid> existingLists = await ownedLists.Select(item => item.Id).ToHashSetAsync(ct);
            Dictionary<Guid, TaskItem> existingTasks = await db.TaskItems
                .Where(item => item.TaskList.OwnerId == ownerId && sourceIds.Contains(item.Id))
                .ToDictionaryAsync(item => item.Id, ct);

            List<TaskList> newLists = [.. batch.Lists.Where(list => !existingLists.Contains(list.Id))];
            List<TaskItem> newTasks = [.. batch.Tasks.Where(task => !existingTasks.ContainsKey(task.Id))];
            List<TaskLink> newLinks = await ReadMissingAsync(batch.Links, db.TaskLinks.Where(link => link.TaskItem.TaskList.OwnerId == ownerId), ct);
            List<TaskStep> newSteps = await ReadMissingAsync(batch.Steps, db.TaskSteps.Where(step => step.TaskItem.TaskList.OwnerId == ownerId), ct);
            List<TaskAttachment> newFiles = await ReadMissingAsync(batch.Attachments, db.TaskAttachments.Where(file => file.TaskItem.TaskList.OwnerId == ownerId), ct);
            HashSet<Guid> restoredTasks = [.. newLinks.Select(link => link.TaskItemId)
                .Concat(newSteps.Select(step => step.TaskItemId))
                .Concat(newFiles.Select(file => file.TaskItemId))
                .Where(existingTasks.ContainsKey)];
            foreach (TaskItem task in batch.Tasks)
            {
                if (existingTasks.TryGetValue(task.Id, out TaskItem? existing) && RestoreDetails(existing, task, preview))
                {
                    restoredTasks.Add(task.Id);
                }
            }

            if (!preview && (newLists.Count > 0 || newTasks.Count > 0 || restoredTasks.Count > 0))
            {
                int position = await ownedLists.Select(list => (int?)list.Position).MaxAsync(ct) ?? -1;
                foreach (TaskList list in newLists)
                {
                    list.Position = ++position;
                }
                db.TaskLists.AddRange(newLists);
                AddWithCreationTimes(newTasks, batch.CreationTimes);
                AddWithCreationTimes(newSteps, batch.CreationTimes);
                db.TaskAttachments.AddRange(newFiles);
                db.TaskLinks.AddRange(newLinks);
                await db.SaveChangesAsync(ct);
                Guid[] changedLists = [.. newLists.Select(list => list.Id).Union(newTasks.Select(task => task.TaskListId))
                    .Union(restoredTasks.Select(id => existingTasks[id].TaskListId))];
                await publisher.PublishListsAsync(changedLists, newLists.Count > 0 || newTasks.Count > 0, ct);
            }

            return new TaskImportReport(batch.Lists.Count, batch.Tasks.Count,
                batch.Tasks.Count(task => task.CompletedAt.HasValue), batch.Steps.Count, batch.Attachments.Count,
                newLists.Count, newTasks.Count, batch.UnsupportedTasks, batch.SharedLists, restoredTasks.Count, batch.Links.Count);
        }

        private static async Task<List<T>> ReadMissingAsync<T>(List<T> source, IQueryable<T> owned, CancellationToken ct)
            where T : BaseEntity<Guid>
        {
            if (source.Count == 0)
            {
                return [];
            }
            Guid[] ids = [.. source.Select(item => item.Id)];
            HashSet<Guid> existing = await owned.Where(item => ids.Contains(item.Id)).Select(item => item.Id).ToHashSetAsync(ct);
            return [.. source.Where(item => !existing.Contains(item.Id))];
        }

        private static bool RestoreDetails(TaskItem existing, TaskItem source, bool preview)
        {
            bool restoreStart = existing.StartsAt is null && source.StartsAt.HasValue;
            bool restoreReminder = existing.ReminderAt is null && source.ReminderAt.HasValue;
            bool hasMissingDetails = restoreStart || restoreReminder
                || (existing.ReminderEnabled is null && source.ReminderEnabled.HasValue)
                || (existing.Progress is null && source.Progress.HasValue)
                || (existing.Recurrence is null && source.Recurrence.HasValue);
            if (!preview && hasMissingDetails)
            {
                if (restoreStart)
                {
                    existing.StartsAt = source.StartsAt;
                    existing.StartTimeZone = source.StartTimeZone;
                }
                if (restoreReminder)
                {
                    existing.ReminderAt = source.ReminderAt;
                    existing.ReminderTimeZone = source.ReminderTimeZone;
                }
                existing.ReminderEnabled ??= source.ReminderEnabled;
                existing.Progress ??= source.Progress;
                existing.Recurrence ??= source.Recurrence;
            }
            return hasMissingDetails;
        }

        private void AddWithCreationTimes<T>(IEnumerable<T> entities, Dictionary<Guid, DateTime> times)
            where T : BaseEntity<Guid>
        {
            foreach (T entity in entities)
            {
                db.Add(entity).Property(item => item.CreatedAt).CurrentValue = times[entity.Id];
            }
        }
    }
}
