// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Globalization;

namespace Tusklet.Server.Models
{
    internal static class UserPreferences
    {
        public const string DefaultTaskListId = "defaultTaskListId";
        public const string DueTodayReminders = "dueTodayReminders";
        public const string OverdueReminders = "overdueReminders";
        public const string SharedTaskAddedNotifications = "sharedTaskAddedNotifications";
        public const string TaskCompletedNotifications = "taskCompletedNotifications";
        private const string TaskDueDatePrefix = "taskDueDate.";

        public static bool TryGetDueDateListId(string key, out Guid listId)
        {
            listId = Guid.Empty;
            return key.StartsWith(TaskDueDatePrefix, StringComparison.Ordinal)
                && Guid.TryParseExact(key.AsSpan(TaskDueDatePrefix.Length), "D", out listId)
                && listId != Guid.Empty
                && key.AsSpan(TaskDueDatePrefix.Length).SequenceEqual(listId.ToString());
        }

        public static bool IsValid(string key, string value)
        {
            if (TryGetDueDateListId(key, out _))
            {
                return IsDueDateShortcut(value)
                    || DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);
            }

            return key switch
            {
                "taskGrouping" => value is "none" or "list" or "status",
                "taskSorting" => value is "listOrder" or "title" or "dueDate" or "importance",
                "openTasksFirst" => value is "on" or "off",
                "taskListId" or DefaultTaskListId => value.Length == 0 || Guid.TryParseExact(value, "D", out Guid listId) && listId != Guid.Empty,
                "taskDueDateShortcut" => IsDueDateShortcut(value),
                "lastTaskListColor" => value.Length == 7 && value[0] == '#'
                    && value.AsSpan(1).IndexOfAnyExcept("0123456789abcdefABCDEF") < 0,
                "timeZone" => value.Length <= 128 && (value == "UTC"
                    || TimeZoneInfo.TryFindSystemTimeZoneById(value, out TimeZoneInfo? zone) && zone.HasIanaId),
                "language" => value is "auto" or "en" or "ru" or "es" or "fr" or "pt"
                    or "id" or "zh-Hans" or "hi" or "bn" or "ar" or "ur",
                DueTodayReminders or OverdueReminders or SharedTaskAddedNotifications or TaskCompletedNotifications => value is "on" or "off",
                _ => false,
            };
        }

        private static bool IsDueDateShortcut(string value) =>
            value is "none" or "today" or "tomorrow" or "week" or "month" or "twoMonths" or "halfYear" or "year";
    }
}
