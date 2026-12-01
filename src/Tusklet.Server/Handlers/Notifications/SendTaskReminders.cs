// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using System.Data;
using System.Text.Json;
using Tusklet.Server.Notifications;
using Tusklet.Server.Realtime;

namespace Tusklet.Server.Handlers.Notifications
{
    internal record SendTaskReminders : IRequest<int>;

    internal class SendTaskRemindersHandler(TuskletDbContext db, PushDelivery delivery, TaskWorkspacePublisher publisher)
        : IRequestHandler<SendTaskReminders, int>
    {
        private const int BatchSize = 32;
        private static readonly TimeSpan Lifetime = TimeSpan.FromDays(1);

        public async Task<int> Handle(SendTaskReminders request, CancellationToken ct)
        {
            DateTime now = DateTime.UtcNow;
            DateTime oldest = now - Lifetime;
            var due = await db.TaskItems.AsNoTracking()
                .Where(item => item.ReminderEnabled == true && item.CompletedAt == null
                    && item.ArchivedAt == null && item.ReminderAt > oldest && item.ReminderAt <= now)
                .OrderBy(item => item.ReminderAt).ThenBy(item => item.Id)
                .Take(BatchSize)
                .Select(item => new { item.Id, item.TaskListId, item.Title, At = item.ReminderAt!.Value,
                    item.TaskList.OwnerId, item.TaskList.Owner.Preferences })
                .ToListAsync(ct);

            foreach (var reminder in due)
            {
                string payload = JsonSerializer.Serialize(new
                {
                    type = "taskReminder",
                    language = reminder.Preferences?.GetValueOrDefault("language") ?? "auto",
                    taskId = reminder.Id,
                    title = reminder.Title,
                });
                await delivery.SendAsync(reminder.OwnerId, now, reminder.At + Lifetime, reminder.Id.ToString("N"), payload, ct);
                if (await DisableDeliveredAsync(reminder.Id, reminder.At, ct))
                {
                    await publisher.PublishListsAsync([reminder.TaskListId], false, ct);
                }
            }
            return due.Count;
        }

        private async Task<bool> DisableDeliveredAsync(Guid id, DateTime at, CancellationToken ct)
        {
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, ct);
            TaskItem? task = await db.TaskItems.SingleOrDefaultAsync(item =>
                item.Id == id && item.ArchivedAt == null && item.ReminderAt == at && item.ReminderEnabled == true, ct);
            if (task is null)
            {
                return false;
            }
            task.ReminderEnabled = false;
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return true;
        }
    }
}
