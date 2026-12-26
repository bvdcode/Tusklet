// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Text.Json;

namespace Tusklet.Server.Handlers.Tasks
{
    internal static class TaskRecurrenceSchedule
    {
        public static (DateOnly Current, DateOnly Next)? GetNext(JsonElement recurrence, DateOnly? dueDate)
        {
            TaskRecurrenceRule? rule = TaskRecurrenceRule.Parse(recurrence);
            if (rule is null)
            {
                return null;
            }

            DateOnly current = dueDate ?? rule.StartDate;
            if (current == DateOnly.MaxValue)
            {
                return null;
            }

            DateOnly earliest = current < rule.StartDate ? rule.StartDate : current.AddDays(1);
            (DateOnly Date, long Number)? next = rule.PatternType switch
            {
                "daily" => NextDaily(rule.StartDate, earliest, rule.Interval),
                "weekly" => NextWeekly(rule.StartDate, earliest, rule.Interval, rule.FirstDayOfWeek, rule.DaysOfWeek),
                "absoluteMonthly" => NextCalendar(rule.StartDate, earliest, rule.Interval, rule.StartDate.Month,
                    rule.DayOfMonth, [], 0, relative: false),
                "relativeMonthly" => NextCalendar(rule.StartDate, earliest, rule.Interval, rule.StartDate.Month,
                    rule.DayOfMonth, rule.DaysOfWeek, rule.WeekIndex, relative: true),
                "absoluteYearly" => NextCalendar(rule.StartDate, earliest, rule.Interval * 12L, rule.Month,
                    rule.DayOfMonth, [], 0, relative: false),
                "relativeYearly" => NextCalendar(rule.StartDate, earliest, rule.Interval * 12L, rule.Month,
                    rule.DayOfMonth, rule.DaysOfWeek, rule.WeekIndex, relative: true),
                _ => null,
            };

            if (next is not { } occurrence)
            {
                return null;
            }

            bool inRange = rule.RangeType switch
            {
                "noEnd" => true,
                "endDate" => rule.EndDate is DateOnly endDate && occurrence.Date <= endDate,
                "numbered" => occurrence.Number <= rule.NumberOfOccurrences,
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

        private static (DateOnly Date, long Number)? NextWeekly(DateOnly start, DateOnly earliest, int interval,
            DayOfWeek firstDayOfWeek, DayOfWeek[] daysOfWeek)
        {
            int startOffset = WeekdayOffset(start.DayOfWeek, firstDayOfWeek);
            int firstWeek = start.DayNumber - startOffset;
            int[] offsets = daysOfWeek.Select(day => WeekdayOffset(day, firstDayOfWeek)).Order().ToArray();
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
            long interval, int month, int dayOfMonth, DayOfWeek[] days, int index, bool relative)
        {
            if (month is < 1 or > 12)
            {
                return null;
            }

            int firstMonth = (start.Year - 1) * 12 + month - 1;
            int earliestMonth = (earliest.Year - 1) * 12 + earliest.Month - 1;
            long period = Math.Max(0, (earliestMonth - firstMonth) / interval);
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

    }
}
