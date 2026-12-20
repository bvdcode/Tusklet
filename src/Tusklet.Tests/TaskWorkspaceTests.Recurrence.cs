// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using NUnit.Framework;
using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Tusklet.Server.Database;
using Tusklet.Server.Models.Dto;

namespace Tusklet.Tests
{
    public partial class TaskWorkspaceTests
    {
        [Test]
        public async Task CompletingARecurringTaskCreatesOneSuccessorAndUndoPreservesEdits()
        {
            await using TuskletFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            string token = await SetUpRecurringWorkspaceAsync(browser);
            await using AsyncServiceScope scope = factory.Services.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            User owner = await db.Users.SingleAsync();
            TaskItem task = new()
            {
                TaskList = new TaskList { Name = "Work", Owner = owner },
                Title = "Print the order",
                Note = "Include the address label",
                Priority = TaskPriority.High,
                Progress = TaskProgress.InProgress,
                DueDate = new DateOnly(2027, 3, 13),
                ReminderAt = new DateTime(2027, 3, 13, 17, 0, 0, DateTimeKind.Utc),
                ReminderTimeZone = "America/Los_Angeles",
                ReminderEnabled = true,
                ReminderDeliveredAt = new DateTime(2027, 3, 13, 17, 0, 1, DateTimeKind.Utc),
                Recurrence = Recurrence("2027-03-13", """{"type":"daily","interval":1}""", occurrences: 2),
            };
            TaskStep step = new() { TaskItem = task, Title = "Print label" };
            db.TaskSteps.Add(step);
            db.TaskSteps.Add(new TaskStep { TaskItem = task, Title = "Print order", Position = 1, CompletedAt = DateTime.UtcNow });
            db.TaskLinks.Add(new TaskLink { TaskItem = task, Url = "https://example.com/order" });
            db.TaskAttachments.Add(new TaskAttachment { TaskItem = task, FileName = "order.txt", ContentType = "text/plain", Content = [1, 2] });
            await db.SaveChangesAsync();

            string tasksPath = $"/api/tasks?listId={task.TaskListId}";
            string path = $"/api/tasks/{task.Id}/completion";
            Task<HttpResponseMessage> checkTask = SendAsync(browser, HttpMethod.Put, path, token, new { isCompleted = true });
            using HttpResponseMessage checkStep = await SendAsync(browser, HttpMethod.Put, $"/api/tasks/{task.Id}/steps/{step.Id}/completion",
                token, new { isCompleted = true });
            using HttpResponseMessage completed = await checkTask;
            TaskItemSummaryDto[] completedItems = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>(tasksPath))!;
            TaskItemSummaryDto next = completedItems.Single(item => item.Id != task.Id);
            using HttpResponseMessage inactive = await SendAsync(browser, HttpMethod.Patch, $"/api/tasks/{task.Id}", token,
                new { reminder = new { at = DateTimeOffset.UtcNow.AddHours(1), timeZone = "UTC" } });
            Assert.That(inactive.StatusCode, Is.EqualTo(HttpStatusCode.Conflict));
            using (Assert.EnterMultipleScope())
            {
                Assert.That(completed.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
                Assert.That(checkStep.StatusCode, Is.EqualTo(HttpStatusCode.OK));
                Assert.That(completedItems.Single(item => item.Id == task.Id).CompletedAt, Is.Not.Null);
                Assert.That(completedItems.Single(item => item.Id == task.Id).CompletedBy, Is.EqualTo("recurrence-admin"));
                Assert.That(next.IsCompleted, Is.False);
                Assert.That(next.CompletedBy, Is.Null);
                Assert.That(next.Progress, Is.Null);
                Assert.That(next.DueDate, Is.EqualTo(new DateOnly(2027, 3, 14)));
                Assert.That(next.ReminderAt, Is.EqualTo(new DateTime(2027, 3, 14, 16, 0, 0, DateTimeKind.Utc)));
                Assert.That(next.ReminderEnabled, Is.True);
                Assert.That(next.Note, Is.EqualTo(task.Note));
                Assert.That(next.IsImportant, Is.True);
                Assert.That(next.Steps.Select(item => item.Title), Is.EqualTo(new[] { "Print label", "Print order" }));
                Assert.That(next.Steps.Select(item => item.IsCompleted), Is.All.False);
                Assert.That(next.Links.Single().Url, Is.EqualTo("https://example.com/order"));
                Assert.That(await db.TaskAttachments.Where(file => file.TaskItemId == next.Id).Select(file => file.Content).SingleAsync(),
                    Is.EqualTo(new byte[] { 1, 2 }));
            }

            using HttpResponseMessage undone = await SendAsync(browser, HttpMethod.Put, path, token, new { isCompleted = false });
            TaskItemSummaryDto reopened = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>(tasksPath))!.Single();
            Assert.That(undone.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            Assert.That(reopened.Id, Is.EqualTo(task.Id));
            Assert.That(reopened.IsCompleted, Is.False);

            using HttpResponseMessage again = await SendAsync(browser, HttpMethod.Put, path, token, new { isCompleted = true });
            TaskItemSummaryDto successor = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>(tasksPath))!.Single(item => !item.IsCompleted);
            string successorPath = $"/api/tasks/{successor.Id}";
            using HttpResponseMessage rename = await SendAsync(browser, HttpMethod.Patch, $"{successorPath}/steps/{successor.Steps[0].Id}",
                token, new { title = "Print and sign label" });
            using HttpResponseMessage reopenAgain = await SendAsync(browser, HttpMethod.Put, path, token, new { isCompleted = false });
            using HttpResponseMessage completeAgain = await SendAsync(browser, HttpMethod.Put, path, token, new { isCompleted = true });
            using HttpResponseMessage finishSeries = await SendAsync(browser, HttpMethod.Put, successorPath + "/completion", token,
                new { isCompleted = true });
            TaskItemSummaryDto[] finished = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>(tasksPath))!;
            using (Assert.EnterMultipleScope())
            {
                Assert.That(again.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
                Assert.That(rename.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
                Assert.That(reopenAgain.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
                Assert.That(completeAgain.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
                Assert.That(finishSeries.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
                Assert.That(finished, Has.Length.EqualTo(2));
                Assert.That(finished.Select(item => item.IsCompleted), Is.All.True);
                Assert.That(finished.Single(item => item.Id == successor.Id).Steps[0].Title, Is.EqualTo("Print and sign label"));
            }
        }

        [Test]
        public async Task CompletingTheLastStepSchedulesTheNextOccurrence()
        {
            await using TuskletFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            string token = await SetUpRecurringWorkspaceAsync(browser);
            await using AsyncServiceScope scope = factory.Services.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            User owner = await db.Users.SingleAsync();
            TaskItem task = new()
            {
                TaskList = new TaskList { Name = "Work", Owner = owner },
                Title = "Close out the month",
                DueDate = new DateOnly(2027, 1, 31),
                Recurrence = Recurrence("2027-01-31", """{"type":"absoluteMonthly","interval":1,"dayOfMonth":31}"""),
            };
            TaskStep step = new() { TaskItem = task, Title = "File receipts" };
            db.TaskSteps.Add(step);
            await db.SaveChangesAsync();

            using HttpResponseMessage completed = await SendAsync(browser, HttpMethod.Put, $"/api/tasks/{task.Id}/steps/{step.Id}/completion",
                token, new { isCompleted = true });
            Assert.That(completed.StatusCode, Is.EqualTo(HttpStatusCode.OK));
            Assert.That((await completed.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("taskCompleted").GetBoolean(), Is.True);
            TaskItemSummaryDto next = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks"))!.Single(item => !item.IsCompleted);
            Assert.That(next.DueDate, Is.EqualTo(new DateOnly(2027, 2, 28)));
            Assert.That(next.Steps.Single().IsCompleted, Is.False);
            string stepPath = $"/api/tasks/{task.Id}/steps/{step.Id}/completion";
            using HttpResponseMessage undo = await SendAsync(browser, HttpMethod.Put, stepPath, token, new { isCompleted = false });
            Assert.That((await undo.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("taskReopened").GetBoolean(), Is.True);
            Assert.That((await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks"))!.Single().IsCompleted, Is.False);
            using HttpResponseMessage redo = await SendAsync(browser, HttpMethod.Put, stepPath, token, new { isCompleted = true });
            redo.EnsureSuccessStatusCode();
            using HttpResponseMessage completedNext = await SendAsync(browser, HttpMethod.Put, $"/api/tasks/{next.Id}/completion",
                token, new { isCompleted = true });
            Assert.That(completedNext.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            TaskItemSummaryDto following = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks"))!.Single(item => !item.IsCompleted);
            Assert.That(following.DueDate, Is.EqualTo(new DateOnly(2027, 3, 31)));
            using HttpResponseMessage archive = await SendAsync(browser, HttpMethod.Patch, $"/api/tasks/{following.Id}", token, new { isArchived = true });
            archive.EnsureSuccessStatusCode();
            using HttpResponseMessage finish = await SendAsync(browser, HttpMethod.Put, $"/api/tasks/{following.Id}/completion", token, new { isCompleted = true });
            finish.EnsureSuccessStatusCode();
            Assert.That(await db.TaskItems.CountAsync(), Is.EqualTo(3));
        }

        [TestCase("2027-01-04", "2027-01-06", "2027-01-18",
            """{"type":"weekly","interval":2,"daysOfWeek":["monday","wednesday"],"firstDayOfWeek":"monday"}""")]
        [TestCase("2027-01-01", "2027-01-28", "2027-02-25",
            """{"type":"relativeMonthly","interval":1,"daysOfWeek":["thursday","friday"],"index":"last"}""")]
        [TestCase("2028-02-29", "2028-02-29", "2029-02-28",
            """{"type":"absoluteYearly","interval":1,"month":2,"dayOfMonth":29}""")]
        [TestCase("2027-11-01", "2027-11-11", "2029-11-08",
            """{"type":"relativeYearly","interval":2,"month":11,"daysOfWeek":["thursday"],"index":"second"}""")]
        public async Task SchedulesThroughTheInclusiveEndDate(string startDate, string currentDueDate, string nextDueDate, string pattern)
        {
            await using TuskletFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            string token = await SetUpRecurringWorkspaceAsync(browser);
            await using AsyncServiceScope scope = factory.Services.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            User owner = await db.Users.SingleAsync();
            TaskItem task = new()
            {
                TaskList = new TaskList { Name = "Work", Owner = owner },
                Title = "Scheduled review",
                DueDate = DateOnly.ParseExact(currentDueDate, "yyyy-MM-dd", CultureInfo.InvariantCulture),
                Recurrence = Recurrence(startDate, pattern, endDate: nextDueDate),
            };
            db.TaskItems.Add(task);
            await db.SaveChangesAsync();

            using HttpResponseMessage completed = await SendAsync(browser, HttpMethod.Put, $"/api/tasks/{task.Id}/completion", token,
                new { isCompleted = true });
            Assert.That(completed.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            TaskItemSummaryDto next = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks"))!.Single(item => !item.IsCompleted);
            Assert.That(next.DueDate, Is.EqualTo(DateOnly.ParseExact(nextDueDate, "yyyy-MM-dd", CultureInfo.InvariantCulture)));
            using HttpResponseMessage completedNext = await SendAsync(browser, HttpMethod.Put, $"/api/tasks/{next.Id}/completion", token,
                new { isCompleted = true });
            Assert.That(completedNext.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            TaskItemSummaryDto[] items = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks"))!;
            Assert.That(items, Has.Length.EqualTo(2));
            Assert.That(items.Select(item => item.IsCompleted), Is.All.True);
        }

        private static async Task<string> SetUpRecurringWorkspaceAsync(HttpClient browser)
        {
            string initialToken = await GetRequestTokenAsync(browser);
            using HttpResponseMessage setup = await SendAsync(browser, HttpMethod.Post, "/api/auth/setup", initialToken,
                new { username = "recurrence-admin", password = "local-test-passphrase" });
            Assert.That(setup.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            return await GetRequestTokenAsync(browser);
        }

        private static JsonElement Recurrence(string startDate, string pattern, string? endDate = null, int? occurrences = null) =>
            JsonSerializer.SerializeToElement(new
            {
                pattern = JsonSerializer.Deserialize<JsonElement>(pattern),
                range = new
                {
                    type = endDate is not null ? "endDate" : occurrences.HasValue ? "numbered" : "noEnd",
                    startDate,
                    endDate,
                    numberOfOccurrences = occurrences,
                },
            });
    }
}
