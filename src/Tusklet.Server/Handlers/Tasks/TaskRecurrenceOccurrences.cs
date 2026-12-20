// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.EntityFrameworkCore;
using System.Security.Cryptography;
using System.Text.Json;

namespace Tusklet.Server.Handlers.Tasks
{
    internal static class TaskRecurrenceOccurrences
    {
        public static async Task<bool> CreateNextAsync(TuskletDbContext db, TaskItem task, CancellationToken ct)
        {
            if (task.ArchivedAt.HasValue || task.Recurrence is not JsonElement recurrence
                || TaskRecurrenceSchedule.GetNext(recurrence, task.DueDate) is not { } dates)
            {
                return false;
            }

            Guid nextId = NextId(task.Id);
            if (await db.TaskItems.AnyAsync(item => item.Id == nextId, ct))
            {
                return false;
            }

            int days = dates.Next.DayNumber - dates.Current.DayNumber;
            TaskItem occurrence = new(nextId)
            {
                TaskListId = task.TaskListId,
                Title = task.Title,
                Note = task.Note,
                Priority = task.Priority,
                DueDate = dates.Next,
                StartsAt = ShiftTimestamp(task.StartsAt, task.StartTimeZone, days),
                StartTimeZone = task.StartTimeZone,
                ReminderAt = ShiftTimestamp(task.ReminderAt, task.ReminderTimeZone, days),
                ReminderTimeZone = task.ReminderTimeZone,
                ReminderEnabled = task.ReminderEnabled,
                Recurrence = recurrence,
                Position = task.Position,
            };

            List<TaskStep> steps = await db.TaskSteps.AsNoTracking().Where(step => step.TaskItemId == task.Id)
                .OrderBy(step => step.Position).ThenBy(step => step.CreatedAt).ThenBy(step => step.Id).ToListAsync(ct);
            List<TaskLink> links = await db.TaskLinks.AsNoTracking().Where(link => link.TaskItemId == task.Id).ToListAsync(ct);
            List<TaskAttachment> attachments = await db.TaskAttachments.AsNoTracking().Where(file => file.TaskItemId == task.Id).ToListAsync(ct);

            List<TaskMemberReminder> reminders = await db.TaskMemberReminders.AsNoTracking().Where(item => item.TaskItemId == task.Id).ToListAsync(ct);
            foreach (TaskMemberReminder reminder in reminders)
            {
                if (ShiftTimestamp(reminder.At, reminder.TimeZone, days) is DateTime nextAt)
                {
                    occurrence.MemberReminders.Add(new TaskMemberReminder
                    {
                        MemberId = reminder.MemberId,
                        At = nextAt,
                        TimeZone = reminder.TimeZone,
                        Enabled = reminder.Enabled,
                    });
                }
            }
            db.TaskItems.Add(occurrence);
            db.TaskSteps.AddRange(steps.Select((step, position) => new TaskStep
            {
                TaskItemId = nextId,
                Title = step.Title,
                Position = position,
            }));
            db.TaskLinks.AddRange(links.Select(link => new TaskLink
            {
                TaskItemId = nextId,
                Url = link.Url,
                DisplayName = link.DisplayName,
                ApplicationName = link.ApplicationName,
                ExternalId = link.ExternalId,
            }));
            db.TaskAttachments.AddRange(attachments.Select(file => new TaskAttachment
            {
                TaskItemId = nextId,
                FileName = file.FileName,
                ContentType = file.ContentType,
                Content = file.Content,
            }));
            await db.SaveChangesAsync(acceptAllChangesOnSuccess: true, ct);
            return true;
        }

        public static async Task<bool> RemoveUnchangedNextAsync(TuskletDbContext db, TaskItem task, CancellationToken ct)
        {
            if (task.Recurrence is null)
            {
                return false;
            }

            Guid nextId = NextId(task.Id);
            TaskItem? occurrence = await db.TaskItems.Include(item => item.Links).SingleOrDefaultAsync(item => item.Id == nextId
                && item.TaskListId == task.TaskListId && item.CreatedAt == item.UpdatedAt
                && item.CompletedAt == null && item.ArchivedAt == null, ct);
            if (occurrence is null || occurrence.Links.Any(link => link.UpdatedAt != occurrence.CreatedAt))
            {
                return false;
            }

            List<TaskStep> steps = await db.TaskSteps.Where(step => step.TaskItemId == nextId).ToListAsync(ct);
            if (steps.Any(step => step.UpdatedAt != occurrence.CreatedAt || step.CompletedAt.HasValue)
                || steps.Count != await db.TaskSteps.CountAsync(step => step.TaskItemId == task.Id, ct))
            {
                return false;
            }

            var attachments = await db.TaskAttachments.Where(file => file.TaskItemId == nextId)
                .Select(file => new { file.Id, file.UpdatedAt }).ToListAsync(ct);
            if (attachments.Any(file => file.UpdatedAt != occurrence.CreatedAt))
            {
                return false;
            }

            List<TaskMemberReminder> reminders = await db.TaskMemberReminders.Where(item => item.TaskItemId == nextId).ToListAsync(ct);
            if (reminders.Any(reminder => reminder.UpdatedAt != occurrence.CreatedAt))
            {
                return false;
            }
            db.TaskMemberReminders.RemoveRange(reminders);
            db.TaskSteps.RemoveRange(steps);
            db.TaskLinks.RemoveRange(occurrence.Links);
            db.TaskAttachments.RemoveRange(attachments.Select(file => new TaskAttachment(file.Id) { TaskItemId = nextId }));
            db.TaskItems.Remove(occurrence);
            await db.SaveChangesAsync(ct);
            return true;
        }

        private static Guid NextId(Guid taskId)
        {
            ReadOnlySpan<byte> purpose = "Tusklet.TaskRecurrence.Next"u8;
            Span<byte> input = stackalloc byte[purpose.Length + 16];
            purpose.CopyTo(input);
            taskId.TryWriteBytes(input[purpose.Length..]);
            Span<byte> hash = stackalloc byte[SHA256.HashSizeInBytes];
            SHA256.HashData(input, hash);
            hash[6] = (byte)((hash[6] & 0x0f) | 0x80);
            hash[8] = (byte)((hash[8] & 0x3f) | 0x80);
            return new Guid(hash[..16], bigEndian: true);
        }

        private static DateTime? ShiftTimestamp(DateTime? timestamp, string? timeZone, int days)
        {
            if (timestamp is not DateTime at)
            {
                return null;
            }
            if (timeZone is null || !TimeZoneInfo.TryFindSystemTimeZoneById(timeZone, out TimeZoneInfo? zone))
            {
                return ShiftDays(at, days);
            }

            DateTime local = TimeZoneInfo.ConvertTimeFromUtc(at, zone);
            if (ShiftDays(local, days) is not DateTime next)
            {
                return null;
            }
            if (zone.IsInvalidTime(next))
            {
                TimeSpan before = zone.GetUtcOffset(ShiftDays(next, -1) ?? next);
                TimeSpan after = zone.GetUtcOffset(ShiftDays(next, 1) ?? next);
                long ticks = next.Ticks + (after - before).Ticks;
                if (ticks < DateTime.MinValue.Ticks || ticks > DateTime.MaxValue.Ticks)
                {
                    return null;
                }
                next = new DateTime(ticks);
            }
            return zone.IsInvalidTime(next) ? null : TimeZoneInfo.ConvertTimeToUtc(next, zone);
        }

        private static DateTime? ShiftDays(DateTime value, int days)
        {
            long ticks = value.Ticks + days * TimeSpan.TicksPerDay;
            return ticks >= DateTime.MinValue.Ticks && ticks <= DateTime.MaxValue.Ticks ? new DateTime(ticks, value.Kind) : null;
        }
    }
}
