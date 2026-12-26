// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Globalization;
using System.Text.Json;

namespace Tusklet.Server.Handlers.Tasks
{
    internal class TaskRecurrenceRule
    {
        private TaskRecurrenceRule(string? patternType, int interval, int month, int dayOfMonth,
            DayOfWeek[] daysOfWeek, DayOfWeek firstDayOfWeek, int weekIndex, DateOnly startDate,
            string? rangeType, DateOnly? endDate, int numberOfOccurrences)
        {
            PatternType = patternType;
            Interval = interval;
            Month = month;
            DayOfMonth = dayOfMonth;
            DaysOfWeek = daysOfWeek;
            FirstDayOfWeek = firstDayOfWeek;
            WeekIndex = weekIndex;
            StartDate = startDate;
            RangeType = rangeType;
            EndDate = endDate;
            NumberOfOccurrences = numberOfOccurrences;
        }

        public string? PatternType { get; }

        public int Interval { get; }

        public int Month { get; }

        public int DayOfMonth { get; }

        public DayOfWeek[] DaysOfWeek { get; }

        public DayOfWeek FirstDayOfWeek { get; }

        public int WeekIndex { get; }

        public DateOnly StartDate { get; }

        public string? RangeType { get; }

        public DateOnly? EndDate { get; }

        public int NumberOfOccurrences { get; }

        public static TaskRecurrenceRule? Parse(JsonElement recurrence)
        {
            JsonElement pattern = Property(recurrence, "pattern");
            JsonElement range = Property(recurrence, "range");
            DateOnly? startDate = ReadDate(range, "startDate");
            int interval = ReadInt(pattern, "interval");
            if (startDate is not { } start || interval < 1)
            {
                return null;
            }

            return new TaskRecurrenceRule(
                ReadString(pattern, "type"),
                interval,
                ReadInt(pattern, "month"),
                ReadInt(pattern, "dayOfMonth"),
                ReadWeekdays(pattern),
                ReadWeekday(ReadString(pattern, "firstDayOfWeek")) ?? DayOfWeek.Sunday,
                ReadWeekIndex(ReadString(pattern, "index")),
                start,
                ReadString(range, "type"),
                ReadDate(range, "endDate"),
                ReadInt(range, "numberOfOccurrences"));
        }

        private static DayOfWeek[] ReadWeekdays(JsonElement pattern)
        {
            JsonElement days = Property(pattern, "daysOfWeek");
            if (days.ValueKind != JsonValueKind.Array)
            {
                return [];
            }

            return days.EnumerateArray().Where(day => day.ValueKind == JsonValueKind.String)
                .Select(day => ReadWeekday(day.GetString())).OfType<DayOfWeek>().Distinct().ToArray();
        }

        private static DayOfWeek? ReadWeekday(string? value) => value switch
        {
            "sunday" => DayOfWeek.Sunday,
            "monday" => DayOfWeek.Monday,
            "tuesday" => DayOfWeek.Tuesday,
            "wednesday" => DayOfWeek.Wednesday,
            "thursday" => DayOfWeek.Thursday,
            "friday" => DayOfWeek.Friday,
            "saturday" => DayOfWeek.Saturday,
            _ => null,
        };

        private static int ReadWeekIndex(string? value) => value switch
        {
            null or "first" => 1,
            "second" => 2,
            "third" => 3,
            "fourth" => 4,
            "last" => -1,
            _ => 0,
        };

        private static DateOnly? ReadDate(JsonElement value, string name) => DateOnly.TryParseExact(ReadString(value, name),
            "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out DateOnly date) ? date : null;

        private static int ReadInt(JsonElement value, string name) => Property(value, name) is { ValueKind: JsonValueKind.Number } item
            && item.TryGetInt32(out int number) ? number : 0;

        private static string? ReadString(JsonElement value, string name) => Property(value, name) is { ValueKind: JsonValueKind.String } item
            ? item.GetString() : null;

        private static JsonElement Property(JsonElement value, string name) => value.ValueKind == JsonValueKind.Object
            && value.TryGetProperty(name, out JsonElement property) ? property : default;
    }
}
