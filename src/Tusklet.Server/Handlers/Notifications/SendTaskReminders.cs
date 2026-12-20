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
            var owners = db.TaskItems
                .Where(task => task.ReminderEnabled == true && task.ReminderDeliveredAt == null && task.CompletedAt == null
                    && task.ArchivedAt == null && task.ReminderAt > oldest && task.ReminderAt <= now)
                .Select(task => new
                {
                    TaskId = task.Id, task.Title, At = task.ReminderAt!.Value, MemberReminderId = (Guid?)null,
                    UserId = task.TaskList.OwnerId, task.TaskList.Owner.Preferences,
                });
            var members = db.TaskMemberReminders
                .Where(item => item.Enabled && item.DeliveredAt == null && item.TaskItem.CompletedAt == null
                    && item.TaskItem.ArchivedAt == null && item.TaskItem.TaskListId == item.Member.TaskListId
                    && item.At > oldest && item.At <= now)
                .Select(item => new
                {
                    TaskId = item.TaskItemId, item.TaskItem.Title, item.At, MemberReminderId = (Guid?)item.Id,
                    item.Member.UserId, item.Member.User.Preferences,
                });
            var candidates = owners.Concat(members)
                .Where(item => db.PushSubscriptions.Any(device => device.UserId == item.UserId));
            var pending = candidates;
            int sent = 0;
            while (sent < BatchSize)
            {
                int limit = BatchSize - sent;
                var due = await pending.OrderBy(item => item.At).ThenBy(item => item.TaskId).ThenBy(item => item.UserId)
                    .Take(limit).ToListAsync(ct);
                foreach (var reminder in due)
                {
                    string payload = JsonSerializer.Serialize(new
                    {
                        type = "taskReminder",
                        language = reminder.Preferences?.GetValueOrDefault("language") ?? "auto",
                        taskId = reminder.TaskId,
                        title = reminder.Title,
                    });
                    int accepted = await delivery.SendAsync(reminder.UserId, now, reminder.At + Lifetime, reminder.TaskId.ToString("N"), payload, ct);
                    if (accepted == 0)
                    {
                        continue;
                    }
                    if (await RecordDeliveryAsync(reminder.TaskId, reminder.MemberReminderId, reminder.At, now, ct))
                    {
                        await publisher.PublishAsync(reminder.UserId, false, reminder.TaskId);
                        sent++;
                    }
                }
                if (due.Count < limit || sent == BatchSize)
                {
                    break;
                }
                DateTime lastTime = due[^1].At;
                Guid lastTask = due[^1].TaskId;
                Guid lastUser = due[^1].UserId;
                pending = candidates
                    .Where(item => item.At > lastTime || item.At == lastTime && (item.TaskId.CompareTo(lastTask) > 0
                        || item.TaskId == lastTask && item.UserId.CompareTo(lastUser) > 0));
            }
            return sent;
        }

        private async Task<bool> RecordDeliveryAsync(Guid taskId, Guid? memberReminderId, DateTime at, DateTime now, CancellationToken ct)
        {
            await using IDbContextTransaction transaction = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, ct);
            if (memberReminderId is Guid id)
            {
                TaskMemberReminder? reminder = await db.TaskMemberReminders.SingleOrDefaultAsync(item =>
                    item.Id == id && item.At == at && item.Enabled && item.DeliveredAt == null, ct);
                if (reminder is null)
                {
                    return false;
                }
                reminder.DeliveredAt = now;
            }
            else
            {
                TaskItem? task = await db.TaskItems.SingleOrDefaultAsync(item =>
                    item.Id == taskId && item.ReminderAt == at && item.ReminderEnabled == true && item.ReminderDeliveredAt == null, ct);
                if (task is null)
                {
                    return false;
                }
                task.ReminderDeliveredAt = now;
            }
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return true;
        }
    }
}
