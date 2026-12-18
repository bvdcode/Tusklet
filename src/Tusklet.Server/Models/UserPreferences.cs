// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Tusklet.Server.Models
{
    internal static class UserPreferences
    {
        public const string DefaultTaskListId = "defaultTaskListId";
        public const string DueTodayReminders = "dueTodayReminders";
        public const string OverdueReminders = "overdueReminders";
        public const string SharedTaskAddedNotifications = "sharedTaskAddedNotifications";
        public const string TaskCompletedNotifications = "taskCompletedNotifications";

        public static bool IsValid(string key, string value)
        {
            return key switch
            {
                "taskGrouping" => value is "none" or "list" or "status",
                "taskSorting" => value is "listOrder" or "title" or "dueDate" or "importance",
                "taskListId" or DefaultTaskListId => value.Length == 0 || Guid.TryParseExact(value, "D", out Guid listId) && listId != Guid.Empty,
                "taskDueDateShortcut" => value is "none" or "today" or "tomorrow" or "week" or "month"
                    or "twoMonths" or "halfYear" or "year",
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
    }
}
