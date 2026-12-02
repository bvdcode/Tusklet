// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Text.Json;
using Tusklet.Server.Models;
using static Tusklet.Server.Database.TaskProgress;

namespace Tusklet.Server.Auth
{
    internal class DemoWorkspace
    {
        private readonly TuskletDbContext _db;
        private readonly User _owner;
        private readonly DateTime _now;
        private readonly DateTime _createdAt;
        private readonly TimeZoneInfo _zone;
        private readonly DateOnly _today;
        private int _nextListPosition;

        public DemoWorkspace(TuskletDbContext db, User owner, DateTime now, string? timeZone)
        {
            _db = db;
            _owner = owner;
            _now = now;
            _createdAt = now.AddDays(-21);
            _zone = timeZone is not null && UserPreferences.IsValid("timeZone", timeZone)
                ? TimeZoneInfo.FindSystemTimeZoneById(timeZone) : TimeZoneInfo.Utc;
            _today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(now, _zone));
        }

        public void Add()
        {
            AddUnlistedTasks();
            AddProductLaunch();
            AddWork();
            AddHome();
            AddGroceries();
            AddTravel();
            AddLearning();
            AddHealth();
            AddMoney();
            AddPets();
            AddIdeas();
            AddPhotography();
            AddWeeklyPlanning();
        }

        private void AddUnlistedTasks()
        {
            AddList(new TaskList(_owner.Id) { Name = "Inbox" },
                WithSteps(Open("Pick three priorities for today", dueInDays: 0, progress: InProgress, important: true,
                    note: "Choose one thing to finish, one person to follow up with, and one small task for later."),
                    1, "Review what is due today", "Choose a main priority", "Block time on the calendar"),
                Open("Send the meeting recap", dueInDays: -2, important: true,
                    note: "Keep it short: decisions, open questions, and who owns the next steps."),
                WithLink(Open("Read the Tusklet release notes", dueInDays: 1, progress: NotStarted,
                    note: "Skim the latest changes and pick a feature to try."),
                    "https://github.com/bvdcode/Tusklet/releases", "Tusklet releases"),
                Open("Wait for a reply about the workshop", dueInDays: 3, progress: WaitingOnOthers),
                Open("Sort the notes from last month", progress: Deferred),
                Completed("Choose a daily planning routine", daysAgo: 1));
        }

        private void AddProductLaunch()
        {
            AddList("Product launch", TaskListIcon.Project, 0xC6BAF2,
                WithSteps(Open("Prepare the launch checklist", dueInDays: 2, progress: InProgress, important: true,
                    note: "Release candidate is ready. Make one pass through the onboarding flow before the announcement."),
                    2, "Write the release notes", "Verify the build", "Check onboarding", "Schedule the announcement"),
                WithLink(Open("Run an accessibility pass", dueInDays: 0),
                    "https://www.w3.org/WAI/standards-guidelines/wcag/", "WCAG overview"),
                Starting(Open("Draft the announcement", dueInDays: 5), hours: 24),
                Open("Get sign-off on the screenshots", dueInDays: 4, progress: WaitingOnOthers),
                Open("Update the landing page", dueInDays: 7, progress: InProgress),
                Completed("Agree on the launch scope", daysAgo: 4),
                Archived("Explore the original landing page layout", daysAgo: 6,
                    note: "The project moved to a different direction. Keep this for reference."));
        }

        private void AddWork()
        {
            AddList("Work", TaskListIcon.Work, 0xACCBF4,
                Open("Reply to the support thread", dueInDays: -1),
                WithSteps(Open("Review the handoff document", dueInDays: 1, progress: InProgress),
                    1, "Check the requirements", "Leave feedback on the mockups", "Confirm the handoff"),
                Open("Schedule the next team check-in", dueInDays: 3),
                Open("Get the updated delivery estimate", dueInDays: 6, progress: WaitingOnOthers),
                Completed("Send notes from the team check-in", daysAgo: 2),
                Archived("Prepare a proposal for the winter event", daysAgo: 8));
        }

        private void AddHome()
        {
            AddList("Home & garden", TaskListIcon.Home, 0xA8DDC4,
                Open("Replace the hallway light bulb", dueInDays: 0),
                WithSteps(Open("Organize the utility closet", dueInDays: 5, progress: InProgress),
                    1, "Empty the shelves", "Group the tools and supplies", "Label the storage boxes"),
                Open("Repot the basil and mint", dueInDays: 8),
                Open("Choose a lamp for the reading corner", progress: Deferred),
                Completed("Tighten the kitchen cabinet handles", daysAgo: 3),
                Archived("Compare larger patio tables", daysAgo: 11));
        }

        private void AddGroceries()
        {
            AddList("Groceries", TaskListIcon.Shopping, 0xF8C6A7,
                Open("Oat milk and eggs"),
                Open("Coffee beans", important: true, note: "Medium roast for the filter brewer."),
                Open("Pasta and cherry tomatoes"),
                Open("Lemons, mint and sparkling water"),
                Open("Apples and plain yogurt"),
                Completed("Dishwasher tablets", daysAgo: 1));
        }

        private void AddTravel()
        {
            AddList("Weekend trip", TaskListIcon.Travel, 0x9FDCDC,
                WithSteps(Open("Pack for the weekend", dueInDays: 9, important: true,
                    note: "One overnight bag. Keep tickets and a charger in the front pocket."),
                    1, "Save tickets offline", "Pack a jacket", "Charge the power bank", "Check the weather"),
                WithLink(Open("Save a map of the neighborhood", dueInDays: 8),
                    "https://www.openstreetmap.org/", "OpenStreetMap"),
                Open("Check the weather before packing", dueInDays: 9),
                Open("Confirm the check-in time", dueInDays: 7, progress: WaitingOnOthers),
                Completed("Compare train times", daysAgo: 2),
                Archived("Look into renting a car", daysAgo: 5));
        }

        private void AddLearning()
        {
            AddList("Learning", TaskListIcon.Study, 0xF5D88B,
                WithLink(Open("Read about progressive web apps", dueInDays: 2, progress: InProgress),
                    "https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps", "MDN guide"),
                Open("Review ten vocabulary cards", dueInDays: 0),
                WithSteps(Open("Finish the accessibility lesson", dueInDays: 6),
                    1, "Watch the introduction", "Try keyboard navigation", "Write down two takeaways"),
                Open("Pick a topic for the next practice project"),
                Completed("Set up the practice project", daysAgo: 3));
        }

        private void AddHealth()
        {
            AddList("Health", TaskListIcon.Health, 0xF5B6C6,
                Remind(Open("Take a lunch break away from the desk", dueInDays: 0), hours: 2),
                Repeat(Open("Stretch for ten minutes", dueInDays: 1), new { type = "daily", interval = 1 }),
                Starting(Open("Plan a weekend walk", dueInDays: 4), hours: 12),
                Open("Book the annual check-up", dueInDays: 12),
                Completed("Take a walk before work", daysAgo: 2));
        }

        private void AddMoney()
        {
            DateOnly nextMonth = _today.AddDays(1 - _today.Day).AddMonths(1);
            AddList("Budget", TaskListIcon.Finance, 0xC9DEA0,
                Open("Review the monthly subscriptions", dueInDays: 3, progress: InProgress),
                Repeat(Open("Close out the monthly budget", dueInDays: nextMonth.DayNumber - _today.DayNumber),
                    new { type = "absoluteMonthly", interval = 1, dayOfMonth = 1 }),
                Open("Compare phone plans", progress: Deferred),
                Open("Categorize the last grocery receipts"),
                Completed("Cancel the unused streaming trial", daysAgo: 4));
        }

        private void AddPets()
        {
            AddList("Pets", TaskListIcon.Dog, 0xE3BCDF,
                Open("Order a fresh bag of dog food", dueInDays: 0, important: true),
                Open("Wash the pet blankets", dueInDays: 2),
                WithSteps(Open("Pack a bag for the dog park", dueInDays: 3),
                    0, "Fill the water bottle", "Pack treats", "Bring spare waste bags"),
                Remind(Open("Confirm the vet appointment", dueInDays: 8, progress: WaitingOnOthers), hours: 24),
                Completed("Replace the collar tag", daysAgo: 3));
        }

        private void AddIdeas()
        {
            AddList("Ideas", TaskListIcon.Ideas, 0xF5D88B,
                Open("Make a photo journal for the neighborhood", note: "One familiar place, photographed in different seasons."),
                Open("Build a shelf for travel books", progress: Deferred),
                Open("Start a weekly recipe swap"),
                Open("Organize a board game night"),
                Archived("Plan an outdoor movie night", daysAgo: 13, note: "Keep the idea for next summer."));
        }

        private void AddPhotography()
        {
            AddList("Photography", TaskListIcon.Camera, 0xBAC7D9,
                WithSteps(Open("Pick eight photos for the portfolio", dueInDays: 5, progress: InProgress),
                    2, "Make a shortlist", "Pick a cover image", "Write captions", "Export the final set"),
                Open("Clean the camera lens and charge the spare battery", dueInDays: 2),
                Open("Explore a sunrise route for the next shoot"),
                Completed("Back up last weekend’s photos", daysAgo: 1),
                Completed("Send the edited portraits", daysAgo: 4));
        }

        private void AddWeeklyPlanning()
        {
            DateOnly tomorrow = _today.AddDays(1);
            AddList("Weekly planning", TaskListIcon.Calendar, 0xACCBF4,
                Repeat(WithSteps(Open("Plan the week ahead", dueInDays: 1, important: true),
                    0, "Review upcoming appointments", "Choose two priorities", "Reserve time for errands"),
                    new { type = "weekly", interval = 1, daysOfWeek = new[] { tomorrow.DayOfWeek.ToString().ToLowerInvariant() } }),
                Open("Choose three dinners for the week", dueInDays: 2),
                Open("Make time for a friend over coffee", dueInDays: 6),
                Open("Review what to move to next week", dueInDays: 7),
                Completed("Clear last week’s inbox", daysAgo: 5));
        }

        private void AddList(string name, TaskListIcon icon, int color, params TaskItem[] tasks)
        {
            AddList(new TaskList { Name = name, Icon = icon, Color = color }, tasks);
        }

        private void AddList(TaskList list, params TaskItem[] tasks)
        {
            list.Owner = _owner;
            list.Position = _nextListPosition++;
            _db.TaskLists.Add(list).Property(item => item.CreatedAt).CurrentValue = _createdAt;
            for (int i = 0; i < tasks.Length; i++)
            {
                TaskItem task = tasks[i];
                task.TaskList = list;
                task.Position = i;
                _db.TaskItems.Add(task).Property(item => item.CreatedAt).CurrentValue = _createdAt;
            }
        }

        private TaskItem Open(string title, int? dueInDays = null, TaskProgress? progress = null,
            bool important = false, string? note = null)
        {
            return new TaskItem
            {
                Title = title,
                Note = note,
                DueDate = dueInDays is int days ? _today.AddDays(days) : null,
                Priority = important ? TaskPriority.High : TaskPriority.Normal,
                Progress = progress,
            };
        }

        private TaskItem Completed(string title, int daysAgo)
        {
            TaskItem task = Open(title, dueInDays: -daysAgo);
            task.CompletedAt = _now.AddDays(-daysAgo);
            return task;
        }

        private TaskItem Archived(string title, int daysAgo, string? note = null)
        {
            TaskItem task = Open(title, note: note);
            task.ArchivedAt = _now.AddDays(-daysAgo);
            return task;
        }

        private TaskItem Starting(TaskItem task, int hours)
        {
            task.StartsAt = _now.AddHours(hours);
            task.StartTimeZone = _zone.Id;
            return task;
        }

        private TaskItem Remind(TaskItem task, int hours)
        {
            task.ReminderAt = _now.AddHours(hours);
            task.ReminderTimeZone = _zone.Id;
            task.ReminderEnabled = true;
            return task;
        }

        private TaskItem Repeat<TPattern>(TaskItem task, TPattern pattern)
        {
            task.Recurrence = JsonSerializer.SerializeToElement(new
            {
                pattern,
                range = new { type = "noEnd", startDate = task.DueDate ?? _today, recurrenceTimeZone = _zone.Id },
            });
            return task;
        }

        private TaskItem WithSteps(TaskItem task, int completed, params string[] titles)
        {
            for (int i = 0; i < titles.Length; i++)
            {
                TaskStep step = new()
                {
                    TaskItem = task,
                    Position = i,
                    Title = titles[i],
                    CompletedAt = i < completed ? _now.AddHours(-2) : null,
                };
                _db.TaskSteps.Add(step).Property(item => item.CreatedAt).CurrentValue = _createdAt;
            }
            return task;
        }

        private static TaskItem WithLink(TaskItem task, string url, string title)
        {
            task.Links.Add(new TaskLink { Url = url, DisplayName = title });
            return task;
        }
    }
}
