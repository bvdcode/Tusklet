// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using NUnit.Framework;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Tusklet.Server;
using Tusklet.Server.Database;
using Tusklet.Server.Models.Dto;

namespace Tusklet.Tests
{
    public partial class AccountTests
    {
        [Test]
        public async Task DemoSignInCreatesPrivateWorkspacesForRegularAccounts()
        {
            await using TuskletFactory factory = new();
            await using WebApplicationFactory<Program> app = EnableDemoMode(factory);
            using HttpClient first = factory.CreateBrowser(app);
            using HttpClient second = factory.CreateBrowser(app);
            JsonElement anonymous = await SessionAsync(first);
            Assert.That(anonymous.GetProperty("setupRequired").GetBoolean(), Is.False);
            Assert.That(anonymous.GetProperty("demoEnabled").GetBoolean(), Is.True);

            using HttpResponseMessage setup = await SendAsync(first, anonymous, HttpMethod.Post, "/api/auth/setup",
                new { username = "admin", password = Password });
            Assert.That(setup.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));

            using HttpResponseMessage newGuest = await SendAsync(first, anonymous, HttpMethod.Post, "/api/auth/login",
                new { username = " Guest ", password = "a" });
            Assert.That(newGuest.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            JsonElement firstSession = await SessionAsync(first);
            JsonElement firstGuest = firstSession.GetProperty("user");
            Assert.That(firstGuest.GetProperty("username").GetString(), Is.EqualTo("Guest"));
            Assert.That(firstGuest.GetProperty("isAdmin").GetBoolean(), Is.False);
            using HttpResponseMessage settings = await first.GetAsync("/api/admin/openid");
            Assert.That(settings.StatusCode, Is.EqualTo(HttpStatusCode.Forbidden));
            TaskItemSummaryDto[] examples = (await first.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks"))!;
            Guid removedExample = examples[0].Id;
            using HttpResponseMessage removed = await SendAsync(first, firstSession, HttpMethod.Delete, $"/api/tasks/{removedExample}");
            Assert.That(removed.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));

            using HttpResponseMessage task = await SendAsync(first, firstSession, HttpMethod.Post, "/api/tasks",
                new { title = "Private demo task" });
            Assert.That(task.StatusCode, Is.EqualTo(HttpStatusCode.Created));

            JsonElement secondAnonymous = await SessionAsync(second);
            using HttpResponseMessage wrong = await SendAsync(second, secondAnonymous, HttpMethod.Post, "/api/auth/login",
                new { username = "guest", password = "b" });
            Assert.That(wrong.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            using HttpResponseMessage otherGuest = await SendAsync(second, secondAnonymous, HttpMethod.Post, "/api/auth/login",
                new { username = "Another guest", password = "b" });
            Assert.That(otherGuest.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            JsonElement secondSession = await SessionAsync(second);
            Assert.That(secondSession.GetProperty("user").GetProperty("id").GetGuid(),
                Is.Not.EqualTo(firstGuest.GetProperty("id").GetGuid()));
            TaskItemSummaryDto[] secondTasks = (await second.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks"))!;
            Assert.That(secondTasks.Select(item => item.Id).Intersect(examples.Select(item => item.Id)), Is.Empty);
            Assert.That(secondTasks.Any(item => item.Title == "Private demo task"), Is.False);

            using HttpResponseMessage logout = await SendAsync(first, firstSession, HttpMethod.Post, "/api/auth/logout");
            Assert.That(logout.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage login = await SendAsync(first, await SessionAsync(first), HttpMethod.Post, "/api/auth/login",
                new { username = "GUEST", password = "a" });
            Assert.That(login.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            TaskItemSummaryDto[] afterLogin = (await first.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks"))!;
            using (Assert.EnterMultipleScope())
            {
                Assert.That(afterLogin, Has.Length.EqualTo(examples.Length));
                Assert.That(afterLogin.Any(item => item.Id == removedExample), Is.False);
                Assert.That(afterLogin.Count(item => item.Title == "Private demo task"), Is.EqualTo(1));
            }
        }

        [Test]
        public async Task DemoWorkspaceIncludesVariedTasksUsingTheGuestsCalendar()
        {
            DateTimeOffset now = new(2030, 1, 8, 3, 0, 0, TimeSpan.Zero);
            const string timeZone = "America/Los_Angeles";
            DateOnly localToday = new(2030, 1, 7);
            await using TuskletFactory factory = new();
            await using WebApplicationFactory<Program> app = EnableDemoMode(factory, new FixedTimeProvider(now));
            using HttpClient browser = factory.CreateBrowser(app);
            using HttpResponseMessage login = await SendAsync(browser, await SessionAsync(browser), HttpMethod.Post, "/api/auth/login",
                new { username = "guest", password = "a", timeZone });
            Assert.That(login.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            JsonElement preferences = (await SessionAsync(browser)).GetProperty("user").GetProperty("preferences");
            TaskListSummaryDto[] lists = (await browser.GetFromJsonAsync<TaskListSummaryDto[]>("/api/tasks/lists"))!;
            TaskItemSummaryDto[] tasks = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks"))!;
            TaskItemSummaryDto[] archived = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks?archived=true"))!;

            using (Assert.EnterMultipleScope())
            {
                Assert.That(preferences.GetProperty("taskGrouping").GetString(), Is.EqualTo("status"));
                Assert.That(preferences.GetProperty("timeZone").GetString(), Is.EqualTo(timeZone));
                Assert.That(lists, Has.Length.EqualTo(13));
                Assert.That(lists[0].Name, Is.EqualTo("Inbox"));
                Assert.That(lists.All(list => list.Icon.HasValue && list.Color.HasValue), Is.True);
                Assert.That(tasks.Length + archived.Length, Is.EqualTo(72));
                Assert.That(archived, Has.Length.EqualTo(5));
                Assert.That(tasks.Any(task => !task.IsCompleted && task.DueDate < localToday), Is.True);
                Assert.That(tasks.Any(task => task.IsImportant && task.DueDate == localToday), Is.True);
                Assert.That(tasks.Any(task => task.DueDate > localToday), Is.True);
                Assert.That(tasks.Any(task => task.DueDate is null), Is.True);
                Assert.That(tasks.Any(task => task.CompletedAt.HasValue), Is.True);
                Assert.That(tasks.Select(task => task.Progress), Does.Contain(TaskProgress.InProgress)
                    .And.Contain(TaskProgress.WaitingOnOthers).And.Contain(TaskProgress.Deferred));
                Assert.That(tasks.Any(task => task.Steps.Any(step => step.IsCompleted)
                    && task.Steps.Any(step => !step.IsCompleted)), Is.True);
                Assert.That(tasks.Any(task => task.Note is not null && task.Links.Count > 0), Is.True);
                Assert.That(tasks.Any(task => task.StartsAt.HasValue && task.StartTimeZone == timeZone), Is.True);
                Assert.That(tasks.Any(task => task.ReminderEnabled == true && task.ReminderAt > now.UtcDateTime
                    && task.ReminderTimeZone == timeZone), Is.True);
                Assert.That(tasks.Where(task => task.Recurrence.HasValue).Select(task =>
                    task.Recurrence!.Value.GetProperty("pattern").GetProperty("type").GetString()),
                    Is.EquivalentTo(new[] { "daily", "weekly", "absoluteMonthly" }));
            }
        }

        [Test]
        public async Task ConcurrentDemoSignInsCannotClaimTheSameUsernameWithDifferentPasswords()
        {
            await using TuskletFactory factory = new();
            await using WebApplicationFactory<Program> app = EnableDemoMode(factory);
            using HttpClient first = factory.CreateBrowser(app);
            using HttpClient second = factory.CreateBrowser(app);
            JsonElement firstSession = await SessionAsync(first);
            JsonElement secondSession = await SessionAsync(second);

            HttpResponseMessage[] responses = await Task.WhenAll(
                SendAsync(first, firstSession, HttpMethod.Post, "/api/auth/login", new { username = "guest", password = "a" }),
                SendAsync(second, secondSession, HttpMethod.Post, "/api/auth/login", new { username = "GUEST", password = "b" }));
            using HttpResponseMessage firstReply = responses[0];
            using HttpResponseMessage secondReply = responses[1];
            Assert.That(responses.Select(response => response.StatusCode),
                Is.EquivalentTo(new[] { HttpStatusCode.NoContent, HttpStatusCode.Unauthorized }));

            await using AsyncServiceScope scope = app.Services.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            User guest = await db.Users.SingleAsync();
            Assert.That(guest.IsAdmin, Is.False);
            Assert.That(await db.TaskLists.CountAsync(list => list.OwnerId == guest.Id), Is.EqualTo(13));
            Assert.That(await db.TaskItems.CountAsync(item => item.TaskList.OwnerId == guest.Id), Is.EqualTo(72));
        }

        [Test]
        public async Task PrivateInstanceRejectsUnknownUsersAndCannotBeStartedInDemoModeWithItsDatabase()
        {
            await using TuskletFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            JsonElement anonymous = await SessionAsync(browser);
            Assert.That(anonymous.GetProperty("demoEnabled").GetBoolean(), Is.False);

            using HttpResponseMessage login = await SendAsync(browser, anonymous, HttpMethod.Post, "/api/auth/login",
                new { username = "guest", password = "a" });
            Assert.That(login.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            Assert.That((await SessionAsync(browser)).GetProperty("setupRequired").GetBoolean(), Is.True);

            using HttpResponseMessage setup = await SendAsync(browser, anonymous, HttpMethod.Post, "/api/auth/setup",
                new { username = "admin", password = Password });
            Assert.That(setup.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            Assert.That(await browser.GetFromJsonAsync<TaskListSummaryDto[]>("/api/tasks/lists"), Is.Empty);

            await using WebApplicationFactory<Program> app = EnableDemoMode(factory);
            Assert.That(() => factory.CreateBrowser(app), Throws.InvalidOperationException
                .With.Message.Contains("Demo mode requires a separate PostgreSQL database"));
        }

        private static WebApplicationFactory<Program> EnableDemoMode(TuskletFactory factory, TimeProvider? clock = null)
        {
            return factory.WithWebHostBuilder(builder =>
            {
                builder.UseSetting("TUSKLET_DEMO_MODE", "true");
                if (clock is not null)
                {
                    builder.ConfigureTestServices(services =>
                    {
                        services.AddSingleton(clock);
                        services.PostConfigure<CookieAuthenticationOptions>(CookieAuthenticationDefaults.AuthenticationScheme,
                            options => options.TimeProvider = TimeProvider.System);
                    });
                }
            });
        }
    }
}
