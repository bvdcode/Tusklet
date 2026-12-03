// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Globalization;
using System.Text.Json;

namespace Tusklet.Server.Handlers.Tasks
{
    internal static class TaskRecurrenceSchedule
    {
        public static (DateOnly Current, DateOnly Next)? GetNext(JsonElement recurrence, DateOnly? dueDate)
        {
            JsonElement pattern = Property(recurrence, "pattern");
            JsonElement range = Property(recurrence, "range");
            int interval = ReadInt(pattern, "interval");
            if (ReadDate(range, "startDate") is not { } start || interval < 1)
            {
                return null;
            }

            DateOnly current = dueDate ?? start;
            if (current == DateOnly.MaxValue)
            {
                return null;
            }

            DateOnly earliest = current < start ? start : current.AddDays(1);
            (DateOnly Date, long Number)? next = ReadString(pattern, "type") switch
            {
                "daily" => NextDaily(start, earliest, interval),
                "weekly" => NextWeekly(start, earliest, interval, pattern),
                "absoluteMonthly" => NextCalendar(start, earliest, interval, start.Month, pattern, relative: false),
                "relativeMonthly" => NextCalendar(start, earliest, interval, start.Month, pattern, relative: true),
                "absoluteYearly" => NextCalendar(start, earliest, interval * 12L, ReadInt(pattern, "month"), pattern, relative: false),
                "relativeYearly" => NextCalendar(start, earliest, interval * 12L, ReadInt(pattern, "month"), pattern, relative: true),
                _ => null,
            };

            if (next is not { } occurrence)
            {
                return null;
            }

            bool inRange = ReadString(range, "type") switch
            {
                "noEnd" => true,
                "endDate" => occurrence.Date <= ReadDate(range, "endDate"),
                "numbered" => occurrence.Number <= ReadInt(range, "numberOfOccurrences"),
                _ => false,
            };
            return inRange ? (current, occurrence.Date) : null;
        }

        private static (DateOnly Date, long Number)? NextDaily(DateOnly start, DateOnly earliest, int interval)
        {
            long periods = (earliest.DayNumber - start.DayNumber + (long)interval - 1) / interval;
            long day = start.DayNumber + periods * interval;
            return day <= DateOnly.MaxValue.DayNumber ? (DateOnly.FromDayNumber((int)day), periods + 1) : null;
        }

        private static (DateOnly Date, long Number)? NextWeekly(DateOnly start, DateOnly earliest, int interval, JsonElement pattern)
        {
            DayOfWeek firstDayOfWeek = ReadWeekday(ReadString(pattern, "firstDayOfWeek")) ?? DayOfWeek.Sunday;
            int startOffset = WeekdayOffset(start.DayOfWeek, firstDayOfWeek);
            int firstWeek = start.DayNumber - startOffset;
            int[] offsets = ReadWeekdays(pattern).Select(day => WeekdayOffset(day, firstDayOfWeek)).Order().ToArray();
            long periodDays = interval * 7L;
            long period = (earliest.DayNumber - firstWeek) / periodDays;
            long week = firstWeek + period * periodDays;
            int index = Array.FindIndex(offsets, offset => week + offset >= earliest.DayNumber);
            if (index < 0)
            {
                period++;
                week += periodDays;
                index = 0;
            }
            if (offsets.Length == 0 || week + offsets[index] > DateOnly.MaxValue.DayNumber)
            {
                return null;
            }

            int excluded = offsets.Count(offset => offset < startOffset);
            long number = period * offsets.Length + index + 1 - excluded;
            return (DateOnly.FromDayNumber((int)(week + offsets[index])), number);
        }

        private static (DateOnly Date, long Number)? NextCalendar(DateOnly start, DateOnly earliest,
            long interval, int month, JsonElement pattern, bool relative)
        {
            if (month is < 1 or > 12)
            {
                return null;
            }

            int firstMonth = (start.Year - 1) * 12 + month - 1;
            int earliestMonth = (earliest.Year - 1) * 12 + earliest.Month - 1;
            long period = Math.Max(0, (earliestMonth - firstMonth) / interval);
            int dayOfMonth = ReadInt(pattern, "dayOfMonth");
            DayOfWeek[] days = relative ? ReadWeekdays(pattern) : [];
            int index = relative ? ReadWeekIndex(ReadString(pattern, "index")) : 0;
            if (relative ? days.Length == 0 || index == 0 : dayOfMonth is < 1 or > 31)
            {
                return null;
            }

            DateOnly first = CalendarDate(firstMonth, dayOfMonth, days, index);
            long targetMonth = firstMonth + period * interval;
            DateOnly candidate = CalendarDate((int)targetMonth, dayOfMonth, days, index);
            if (candidate < earliest)
            {
                period++;
                targetMonth += interval;
                if (targetMonth >= DateOnly.MaxValue.Year * 12)
                {
                    return null;
                }
                candidate = CalendarDate((int)targetMonth, dayOfMonth, days, index);
            }
            return (candidate, period + (first < start ? 0 : 1));
        }

        private static DateOnly CalendarDate(int monthNumber, int dayOfMonth, DayOfWeek[] days, int index)
        {
            int year = monthNumber / 12 + 1;
            int month = monthNumber % 12 + 1;
            int lastDay = DateTime.DaysInMonth(year, month);
            if (index == 0)
            {
                return new DateOnly(year, month, Math.Min(dayOfMonth, lastDay));
            }

            if (index == -1)
            {
                DayOfWeek lastWeekday = new DateOnly(year, month, lastDay).DayOfWeek;
                return new DateOnly(year, month, days.Min(day => lastDay - WeekdayOffset(lastWeekday, day)));
            }

            DayOfWeek firstWeekday = new DateOnly(year, month, 1).DayOfWeek;
            return new DateOnly(year, month, 1 + (index - 1) * 7 + days.Min(day => WeekdayOffset(day, firstWeekday)));
        }

        private static int WeekdayOffset(DayOfWeek day, DayOfWeek firstDay) => ((int)day - (int)firstDay + 7) % 7;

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
