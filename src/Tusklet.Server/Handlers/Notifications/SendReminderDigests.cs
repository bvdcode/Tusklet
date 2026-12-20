// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using System.Text.Json;
using Tusklet.Server.Handlers.Tasks;
using Tusklet.Server.Models;
using Tusklet.Server.Notifications;

namespace Tusklet.Server.Handlers.Notifications
{
    internal record SendReminderDigests : IRequest<int>;

    internal class SendReminderDigestsHandler(TuskletDbContext db, PushDelivery delivery, TimeProvider clock,
        ILogger<SendReminderDigestsHandler> logger) : IRequestHandler<SendReminderDigests, int>
    {
        private static readonly TimeSpan ClaimLifetime = TimeSpan.FromMinutes(10);

        public async Task<int> Handle(SendReminderDigests request, CancellationToken ct)
        {
            DateTime now = clock.GetUtcNow().UtcDateTime;
            DateOnly utcDate = DateOnly.FromDateTime(now);
            DateOnly firstDate = utcDate.AddDays(-1);
            DateOnly lastDate = utcDate.AddDays(1);
            var users = await db.Users.AsNoTracking()
                .Where(user => user.Preferences != null
                    && (user.Preferences[UserPreferences.DueTodayReminders] == "on"
                        || user.Preferences[UserPreferences.OverdueReminders] == "on")
                    && db.PushSubscriptions.Any(subscription => subscription.UserId == user.Id))
                .Select(user => new { user.Id, Preferences = user.Preferences! })
                .ToListAsync(ct);
            if (users.Count == 0)
            {
                return 0;
            }
            DateTime abandonedBefore = DateTime.UtcNow - ClaimLifetime;
            var deliveries = await db.ReminderDigests.AsNoTracking()
                .Where(digest => digest.Date >= firstDate && digest.Date <= lastDate)
                .Where(digest => digest.AcceptedAt != null || digest.CreatedAt >= abandonedBefore)
                .Select(digest => new { digest.UserId, digest.Date }).ToListAsync(ct);
            var claimed = deliveries.ToHashSet();

            int sent = 0;
            foreach (var user in users)
            {
                string? timeZone = user.Preferences.GetValueOrDefault("timeZone");
                if (timeZone is null || !TimeZoneInfo.TryFindSystemTimeZoneById(timeZone, out TimeZoneInfo? zone))
                {
                    continue;
                }
                DateTime local = TimeZoneInfo.ConvertTimeFromUtc(now, zone);
                DateOnly date = DateOnly.FromDateTime(local);
                if (local.Hour != 9 || claimed.Contains(new { UserId = user.Id, Date = date }))
                {
                    continue;
                }
                bool todayEnabled = user.Preferences.GetValueOrDefault(UserPreferences.DueTodayReminders) == "on";
                bool overdueEnabled = user.Preferences.GetValueOrDefault(UserPreferences.OverdueReminders) == "on";
                var counts = await db.TasksFor(user.Id).AsNoTracking()
                    .Where(item => item.CompletedAt == null && item.ArchivedAt == null
                        && (todayEnabled && item.DueDate == date || overdueEnabled && item.DueDate < date))
                    .GroupBy(item => item.DueDate == date)
                    .Select(group => new { Today = group.Key, Count = group.Count() }).ToListAsync(ct);
                int today = counts.SingleOrDefault(item => item.Today)?.Count ?? 0;
                int overdue = counts.SingleOrDefault(item => !item.Today)?.Count ?? 0;
                if (today + overdue == 0)
                {
                    continue;
                }
                ReminderDigest? digest = await ClaimAsync(user.Id, date, abandonedBefore, ct);
                if (digest is null)
                {
                    continue;
                }
                string payload = JsonSerializer.Serialize(new
                {
                    type = "reminderDigest",
                    language = user.Preferences.GetValueOrDefault("language") ?? "auto",
                    today,
                    overdue,
                });
                if (await delivery.SendAsync(user.Id, now, DateTime.UtcNow.AddHours(3), "reminder-digest", payload, ct) > 0)
                {
                    digest.AcceptedAt = DateTime.UtcNow;
                    sent++;
                }
                else
                {
                    db.ReminderDigests.Remove(digest);
                }
                await db.SaveChangesAsync(ct);
            }
            return sent;
        }

        private async Task<ReminderDigest?> ClaimAsync(Guid userId, DateOnly date, DateTime abandonedBefore, CancellationToken ct)
        {
            ReminderDigest? abandoned = await db.ReminderDigests.SingleOrDefaultAsync(item => item.UserId == userId
                && item.Date == date && item.AcceptedAt == null && item.CreatedAt < abandonedBefore, ct);
            if (abandoned is not null)
            {
                db.ReminderDigests.Remove(abandoned);
            }
            ReminderDigest digest = new() { UserId = userId, Date = date };
            db.ReminderDigests.Add(digest);
            try
            {
                await db.SaveChangesAsync(ct);
                return digest;
            }
            catch (DbUpdateException exception) when (exception is DbUpdateConcurrencyException ||
                exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
            {
                logger.LogDebug("A reminder digest has already been claimed for this date");
                db.Entry(digest).State = EntityState.Detached;
                if (abandoned is not null)
                {
                    db.Entry(abandoned).State = EntityState.Detached;
                }
                return null;
            }
        }
    }
}
