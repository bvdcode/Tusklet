// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using NUnit.Framework;
using Quartz;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using Tusklet.Server;
using Tusklet.Server.Database;
using Tusklet.Server.Jobs;
using Tusklet.Server.Models.Dto;

namespace Tusklet.Tests
{
    public partial class TaskWorkspaceTests
    {
        [Test]
        public async Task CreatesTasksInTheRequestedListAndUpdatesCompletionForTheOwner()
        {
            await using TuskletFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            using HttpResponseMessage anonymousTasks = await browser.GetAsync("/api/tasks");
            Assert.That(anonymousTasks.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            string initialToken = await GetRequestTokenAsync(browser);
            using HttpResponseMessage setup = await SendAsync(browser, HttpMethod.Post, "/api/auth/setup", initialToken,
                new { username = "workspace-admin", password = "local-test-passphrase" });
            Assert.That(setup.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            string token = await GetRequestTokenAsync(browser);

            HttpResponseMessage[] creations = await Task.WhenAll(
                SendAsync(browser, HttpMethod.Post, "/api/tasks", token,
                    new { title = "  Read the draft  ", note = "  Check the introduction  ", dueDate = "2026-12-01", isImportant = true }),
                SendAsync(browser, HttpMethod.Post, "/api/tasks", token, new { title = "Send the draft" }));
            using HttpResponseMessage first = creations[0];
            using HttpResponseMessage second = creations[1];
            Assert.That(creations.Select(response => response.StatusCode), Is.All.EqualTo(HttpStatusCode.Created));
            Guid listId = (await first.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("listId").GetGuid();
            Assert.That((await second.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("listId").GetGuid(), Is.EqualTo(listId));

            TaskListSummaryDto[]? lists = await browser.GetFromJsonAsync<TaskListSummaryDto[]>("/api/tasks/lists");
            Assert.That(lists?.Single().Name, Is.EqualTo("Inbox"));
            Assert.That(lists?.Single().Id, Is.EqualTo(listId));
            TaskItemSummaryDto[]? items = await browser.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={listId}");
            TaskItemSummaryDto task = items!.Single(item => item.Title == "Read the draft");
            using (Assert.EnterMultipleScope())
            {
                Assert.That(items, Has.Length.EqualTo(2));
                Assert.That(task.Note, Is.EqualTo("Check the introduction"));
                Assert.That(task.DueDate, Is.EqualTo(new DateOnly(2026, 12, 1)));
                Assert.That(task.IsImportant, Is.True);
            }

            string completionPath = $"/api/tasks/{task.Id}/completion";
            DateTime completingAt = DateTime.UtcNow;
            using HttpResponseMessage completed = await SendAsync(browser, HttpMethod.Put, completionPath, token, new { isCompleted = true });
            Assert.That(completed.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            TaskItemSummaryDto[]? completedItems = await browser.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={listId}");
            TaskItemSummaryDto finished = completedItems!.Single(item => item.Id == task.Id);
            Assert.That(finished.IsCompleted, Is.True);
            Assert.That(finished.CompletedAt, Is.InRange(completingAt, DateTime.UtcNow));
            using HttpResponseMessage reopened = await SendAsync(browser, HttpMethod.Put, completionPath, token, new { isCompleted = false });
            Assert.That(reopened.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));

            await using AsyncServiceScope scope = factory.Services.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            User owner = await db.Users.SingleAsync();
            TaskList selected = new() { Owner = owner, Name = "Work", Position = 1 };
            TaskItem otherTask = new()
            {
                Title = "Another owner's task",
                TaskList = new TaskList
                {
                    Name = "Private",
                    Owner = new User { Username = "other-user", NormalizedUsername = "OTHER-USER", PasswordHash = "test-hash" },
                },
            };
            db.TaskLists.Add(selected);
            db.TaskItems.Add(otherTask);
            await db.SaveChangesAsync();

            using HttpResponseMessage selectedResponse = await SendAsync(browser, HttpMethod.Post, "/api/tasks", token,
                new { title = "In the selected list", listId = selected.Id });
            Assert.That(selectedResponse.StatusCode, Is.EqualTo(HttpStatusCode.Created));
            using HttpResponseMessage forbiddenList = await SendAsync(browser, HttpMethod.Post, "/api/tasks", token,
                new { title = "Outside my account", listId = otherTask.TaskListId });
            using HttpResponseMessage forbiddenCompletion = await SendAsync(browser, HttpMethod.Put,
                $"/api/tasks/{otherTask.Id}/completion", token, new { isCompleted = true });

            string taskPath = $"/api/tasks/{task.Id}";
            using HttpResponseMessage forbiddenEdit = await SendAsync(browser, HttpMethod.Patch,
                $"/api/tasks/{otherTask.Id}", token, new { title = "Not my task" });
            using HttpResponseMessage forbiddenMove = await SendAsync(browser, HttpMethod.Patch, taskPath, token,
                new { listId = otherTask.TaskListId, title = "Not my list" });
            using HttpResponseMessage invalidTitle = await SendAsync(browser, HttpMethod.Patch, taskPath, token,
                new { title = "   " });
            using HttpResponseMessage renamed = await SendAsync(browser, HttpMethod.Patch, taskPath, token,
                new { listId = selected.Id, title = "  Review the draft  ", isImportant = false });
            Assert.That(renamed.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));

            TaskItemSummaryDto[]? movedItems = await browser.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={selected.Id}");
            TaskItemSummaryDto moved = movedItems!.Last();
            using (Assert.EnterMultipleScope())
            {
                Assert.That(forbiddenEdit.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
                Assert.That(forbiddenMove.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
                Assert.That(invalidTitle.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
                Assert.That(moved.Id, Is.EqualTo(task.Id));
                Assert.That(moved.Title, Is.EqualTo("Review the draft"));
                Assert.That(moved.Note, Is.EqualTo(task.Note));
                Assert.That(moved.DueDate, Is.EqualTo(task.DueDate));
                Assert.That(moved.IsImportant, Is.False);
            }

            using HttpResponseMessage cleared = await SendAsync(browser, HttpMethod.Patch, taskPath, token,
                new { note = (string?)null, dueDate = (DateOnly?)null });
            Assert.That(cleared.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            TaskItemSummaryDto[]? clearedItems = await browser.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={selected.Id}");
            TaskItemSummaryDto clearedTask = clearedItems!.Single(item => item.Id == task.Id);
            TaskItemSummaryDto[]? allTasks = await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks");
            TaskItemSummaryDto[]? unfilteredTasks = await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks?listId=");
            TaskItemSummaryDto[]? otherTasks = await browser.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={otherTask.TaskListId}");
            using HttpResponseMessage invalidFilter = await browser.GetAsync("/api/tasks?listId=invalid");

            using (Assert.EnterMultipleScope())
            {
                Assert.That(forbiddenList.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
                Assert.That(forbiddenCompletion.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
                Assert.That(clearedTask.Note, Is.Null);
                Assert.That(clearedTask.DueDate, Is.Null);
                Assert.That(clearedTask.CompletedAt, Is.Null);
                Assert.That(await db.TaskItems.AnyAsync(item => item.TaskListId == selected.Id && item.Title == "In the selected list"), Is.True);
                Assert.That(await db.TaskItems.AnyAsync(item => item.Id == task.Id && item.CompletedAt == null), Is.True);
                Assert.That(allTasks?.Select(item => item.ListId), Is.EqualTo(new[] { listId, selected.Id, selected.Id }));
                Assert.That(allTasks?.Any(item => item.Id == otherTask.Id), Is.False);
                Assert.That(unfilteredTasks?.Select(item => item.Id), Is.EqualTo(allTasks?.Select(item => item.Id)));
                Assert.That(otherTasks, Is.Empty);
                Assert.That(invalidFilter.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            }

            db.TaskSteps.Add(new TaskStep { TaskItemId = task.Id, Title = "Proofread" });
            db.TaskAttachments.Add(new TaskAttachment { TaskItemId = task.Id, FileName = "draft.txt", ContentType = "text/plain", Content = [1] });
            db.TaskLinks.Add(new TaskLink { TaskItemId = task.Id, Url = "https://example.com" });
            await db.SaveChangesAsync();

            using HttpResponseMessage missingToken = await browser.DeleteAsync(taskPath);
            using HttpResponseMessage forbiddenDelete = await SendAsync(browser, HttpMethod.Delete, $"/api/tasks/{otherTask.Id}", token);
            using HttpResponseMessage deleted = await SendAsync(browser, HttpMethod.Delete, taskPath, token);
            using HttpResponseMessage deletedAgain = await SendAsync(browser, HttpMethod.Delete, taskPath, token);
            using (Assert.EnterMultipleScope())
            {
                Assert.That(missingToken.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
                Assert.That(forbiddenDelete.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
                Assert.That(deleted.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
                Assert.That(deletedAgain.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
                Assert.That(await db.TaskItems.AnyAsync(item => item.Id == otherTask.Id), Is.True);
                Assert.That(await db.TaskItems.AnyAsync(item => item.Id == task.Id), Is.False);
                Assert.That(await db.TaskSteps.AnyAsync(item => item.TaskItemId == task.Id), Is.False);
                Assert.That(await db.TaskAttachments.AnyAsync(item => item.TaskItemId == task.Id), Is.False);
                Assert.That(await db.TaskLinks.AnyAsync(item => item.TaskItemId == task.Id), Is.False);
            }
        }

        [Test]
        public async Task UpdatesChecklistStepsForTheTaskOwner()
        {
            await using TuskletFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            string initialToken = await GetRequestTokenAsync(browser);
            using HttpResponseMessage setup = await SendAsync(browser, HttpMethod.Post, "/api/auth/setup", initialToken,
                new { username = "checklist-admin", password = "local-test-passphrase" });
            Assert.That(setup.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            string token = await GetRequestTokenAsync(browser);

            await using AsyncServiceScope scope = factory.Services.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            User owner = await db.Users.SingleAsync();
            TaskItem task = new() { Title = "Print the pack", TaskList = new TaskList { Name = "Work", Owner = owner } };
            TaskItem otherTask = new()
            {
                Title = "Private task",
                TaskList = new TaskList
                {
                    Name = "Private",
                    Owner = new User { Username = "other-user", NormalizedUsername = "OTHER-USER", PasswordHash = "test-hash" },
                },
            };
            TaskStep otherStep = new() { TaskItem = otherTask, Title = "Private step" };
            db.TaskItems.Add(task);
            db.TaskSteps.Add(otherStep);
            await db.SaveChangesAsync();

            string stepsPath = $"/api/tasks/{task.Id}/steps";
            using HttpResponseMessage first = await SendAsync(browser, HttpMethod.Post, stepsPath, token, new { title = "  Print labels  " });
            using HttpResponseMessage second = await SendAsync(browser, HttpMethod.Post, stepsPath, token, new { title = "Print instructions" });
            Assert.That(first.StatusCode, Is.EqualTo(HttpStatusCode.Created));
            Assert.That(second.StatusCode, Is.EqualTo(HttpStatusCode.Created));
            TaskStepDto firstStep = (await first.Content.ReadFromJsonAsync<TaskStepDto>())!;
            TaskStepDto secondStep = (await second.Content.ReadFromJsonAsync<TaskStepDto>())!;
            Assert.That(firstStep.Title, Is.EqualTo("Print labels"));

            using HttpResponseMessage completed = await SendAsync(browser, HttpMethod.Put, $"{stepsPath}/{firstStep.Id}/completion", token,
                new { isCompleted = true });
            Assert.That(completed.StatusCode, Is.EqualTo(HttpStatusCode.OK));
            TaskItemSummaryDto[]? items = await browser.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={task.TaskListId}");
            TaskItemSummaryDto item = items!.Single();
            Assert.That(item.Steps.Select(step => step.Id), Is.EqualTo(new[] { firstStep.Id, secondStep.Id }));
            Assert.That(item.Steps.Select(step => step.IsCompleted), Is.EqualTo(new[] { true, false }));
            Assert.That(item.IsCompleted, Is.False);

            using HttpResponseMessage renamed = await SendAsync(browser, HttpMethod.Patch, $"{stepsPath}/{firstStep.Id}", token,
                new { title = "  Print shipping labels  " });
            Assert.That(renamed.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            string otherPath = $"/api/tasks/{otherTask.Id}/steps";
            using HttpResponseMessage privateCreate = await SendAsync(browser, HttpMethod.Post, otherPath, token, new { title = "Private" });
            using HttpResponseMessage privateChange = await SendAsync(browser, HttpMethod.Put, $"{otherPath}/{otherStep.Id}/completion", token,
                new { isCompleted = true });
            using HttpResponseMessage privateRename = await SendAsync(browser, HttpMethod.Patch, $"{otherPath}/{otherStep.Id}", token,
                new { title = "Private" });
            using HttpResponseMessage wrongTask = await SendAsync(browser, HttpMethod.Delete, $"{stepsPath}/{otherStep.Id}", token);
            using HttpResponseMessage reopened = await SendAsync(browser, HttpMethod.Put, $"{stepsPath}/{firstStep.Id}/completion", token,
                new { isCompleted = false });
            Task<HttpResponseMessage> checkFirst = SendAsync(browser, HttpMethod.Put, $"{stepsPath}/{firstStep.Id}/completion", token,
                new { isCompleted = true });
            Task<HttpResponseMessage> checkSecond = SendAsync(browser, HttpMethod.Put, $"{stepsPath}/{secondStep.Id}/completion", token,
                new { isCompleted = true });
            using HttpResponseMessage firstChecked = await checkFirst;
            using HttpResponseMessage secondChecked = await checkSecond;
            JsonElement firstResult = await firstChecked.Content.ReadFromJsonAsync<JsonElement>();
            JsonElement secondResult = await secondChecked.Content.ReadFromJsonAsync<JsonElement>();
            using HttpResponseMessage uncheckedAfterCompletion = await SendAsync(browser, HttpMethod.Put, $"{stepsPath}/{firstStep.Id}/completion", token,
                new { isCompleted = false });
            using HttpResponseMessage removed = await SendAsync(browser, HttpMethod.Delete, $"{stepsPath}/{secondStep.Id}", token);
            using (Assert.EnterMultipleScope())
            {
                Assert.That(privateCreate.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
                Assert.That(privateChange.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
                Assert.That(privateRename.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
                Assert.That(wrongTask.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
                Assert.That(reopened.StatusCode, Is.EqualTo(HttpStatusCode.OK));
                Assert.That(firstChecked.StatusCode, Is.EqualTo(HttpStatusCode.OK));
                Assert.That(secondChecked.StatusCode, Is.EqualTo(HttpStatusCode.OK));
                Assert.That(firstResult.GetProperty("taskCompleted").GetBoolean(),
                    Is.Not.EqualTo(secondResult.GetProperty("taskCompleted").GetBoolean()));
                Assert.That(uncheckedAfterCompletion.StatusCode, Is.EqualTo(HttpStatusCode.OK));
                Assert.That(removed.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
                Assert.That(await db.TaskSteps.AnyAsync(step => step.Id == otherStep.Id && step.CompletedAt == null), Is.True);
            }

            TaskItemSummaryDto[]? remaining = await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks");
            Assert.That(remaining!.Single().IsCompleted, Is.False);
            Assert.That(remaining!.Single().CompletedAt, Is.Null);
            Assert.That(remaining!.Single().CompletedBy, Is.Null);
            Assert.That(remaining!.Single().Steps.Single().Id, Is.EqualTo(firstStep.Id));
            Assert.That(remaining!.Single().Steps.Single().Title, Is.EqualTo("Print shipping labels"));
            Assert.That(remaining!.Single().Steps.Single().IsCompleted, Is.False);
        }

        [Test]
        public async Task ArchivesAndRestoresAnUnfinishedTaskWithoutChangingItsDetails()
        {
            await using TuskletFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            string initialToken = await GetRequestTokenAsync(browser);
            using HttpResponseMessage setup = await SendAsync(browser, HttpMethod.Post, "/api/auth/setup", initialToken,
                new { username = "workspace-admin", password = "local-test-passphrase" });
            Assert.That(setup.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            string token = await GetRequestTokenAsync(browser);

            DateOnly dueDate = new(2026, 11, 28);
            using HttpResponseMessage create = await SendAsync(browser, HttpMethod.Post, "/api/tasks", token,
                new { title = "Revisit the prototype", note = "Keep the original sketches", dueDate, isImportant = true });
            Assert.That(create.StatusCode, Is.EqualTo(HttpStatusCode.Created));
            TaskItemSummaryDto task = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks"))!.Single();
            string path = $"/api/tasks/{task.Id}";
            using HttpResponseMessage step = await SendAsync(browser, HttpMethod.Post, path + "/steps", token,
                new { title = "Compare versions" });
            Assert.That(step.StatusCode, Is.EqualTo(HttpStatusCode.Created));

            using HttpResponseMessage archive = await SendAsync(browser, HttpMethod.Patch, path, token, new { isArchived = true });
            Assert.That(archive.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            Assert.That(await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks"), Is.Empty);
            string archivePath = $"/api/tasks?listId={task.ListId}&archived=true";
            TaskItemSummaryDto archived = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>(archivePath))!.Single();
            using HttpResponseMessage archiveAgain = await SendAsync(browser, HttpMethod.Patch, path, token, new { isArchived = true });
            Assert.That(archiveAgain.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            TaskItemSummaryDto unchanged = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>(archivePath))!.Single();

            using HttpResponseMessage restore = await SendAsync(browser, HttpMethod.Patch, path, token, new { isArchived = false });
            Assert.That(restore.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            TaskItemSummaryDto restored = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks"))!.Single();
            using (Assert.EnterMultipleScope())
            {
                Assert.That(archived.ArchivedAt, Is.Not.Null);
                Assert.That(unchanged.ArchivedAt, Is.EqualTo(archived.ArchivedAt));
                Assert.That(restored.Id, Is.EqualTo(task.Id));
                Assert.That(restored.ArchivedAt, Is.Null);
                Assert.That(restored.IsCompleted, Is.False);
                Assert.That(restored.IsImportant, Is.True);
                Assert.That(restored.DueDate, Is.EqualTo(dueDate));
                Assert.That(restored.Note, Is.EqualTo(task.Note));
                Assert.That(restored.Steps.Single().Title, Is.EqualTo("Compare versions"));
                Assert.That(await browser.GetFromJsonAsync<TaskItemSummaryDto[]>(archivePath), Is.Empty);
            }
        }

        [Test]
        public async Task ConfiguresAndDeliversATaskReminderWithoutReplayingOldReminders()
        {
            await using TuskletFactory factory = new();
            using TestPushService transport = new(taskReminder: true);
            await using WebApplicationFactory<Program> app = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
                services.AddHttpClient("WebPushSender").ConfigurePrimaryHttpMessageHandler(() => transport)));
            using HttpClient browser = factory.CreateBrowser(app);
            string initialToken = await GetRequestTokenAsync(browser);
            using HttpResponseMessage setup = await SendAsync(browser, HttpMethod.Post, "/api/auth/setup", initialToken,
                new { username = "workspace-admin", password = "local-test-passphrase" });
            Assert.That(setup.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            string token = await GetRequestTokenAsync(browser);

            using ECDiffieHellman key = ECDiffieHellman.Create(ECCurve.NamedCurves.nistP256);
            ECPoint point = key.ExportParameters(false).Q;
            string publicKey = WebEncoders.Base64UrlEncode([4, .. point.X!, .. point.Y!]);
            string authSecret = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(16));
            using HttpResponseMessage subscribe = await SendAsync(browser, HttpMethod.Put, "/api/push", token,
                new { endpoint = "https://fcm.googleapis.com/task-reminders", publicKey, authSecret });
            Assert.That(subscribe.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage create = await SendAsync(browser, HttpMethod.Post, "/api/tasks", token,
                new { title = "Take out recycling" });
            Assert.That(create.StatusCode, Is.EqualTo(HttpStatusCode.Created));
            TaskItemSummaryDto created = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks"))!.Single();
            string path = $"/api/tasks/{created.Id}";

            DateTimeOffset future = new(2035, 4, 1, 9, 0, 0, TimeSpan.FromHours(-7));
            using HttpResponseMessage past = await SendAsync(browser, HttpMethod.Patch, path, token,
                new { reminder = new { at = DateTimeOffset.UtcNow.AddMinutes(-1), timeZone = "America/Los_Angeles" } });
            Assert.That(past.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            using HttpResponseMessage schedule = await SendAsync(browser, HttpMethod.Patch, path, token,
                new { reminder = new { at = future, timeZone = "America/Los_Angeles" } });
            Assert.That(schedule.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            TaskItemSummaryDto stored = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks"))!.Single();
            Assert.That(stored.ReminderAt, Is.EqualTo(future.UtcDateTime));
            Assert.That(stored.ReminderTimeZone, Is.EqualTo("America/Los_Angeles"));
            Assert.That(stored.ReminderEnabled, Is.True);
            using HttpResponseMessage disable = await SendAsync(browser, HttpMethod.Patch, path, token,
                new { reminder = new { at = (DateTimeOffset?)null } });
            Assert.That(disable.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            TaskItemSummaryDto stopped = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks"))!.Single();
            Assert.That(stopped.ReminderAt, Is.EqualTo(future.UtcDateTime));
            Assert.That(stopped.ReminderEnabled, Is.False);

            await using AsyncServiceScope scope = app.Services.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            TaskItem task = await db.TaskItems.SingleAsync();
            task.ReminderAt = DateTime.UtcNow.AddSeconds(-2);
            task.ReminderEnabled = true;
            db.TaskItems.Add(new TaskItem
            {
                TaskListId = task.TaskListId, Title = "An old imported task",
                ReminderEnabled = true, ReminderAt = DateTime.UtcNow.AddDays(-7),
            });
            db.TaskItems.Add(new TaskItem
            {
                TaskListId = task.TaskListId, Title = "An archived task",
                ArchivedAt = DateTime.UtcNow, ReminderEnabled = true, ReminderAt = DateTime.UtcNow.AddMinutes(-1),
            });
            const int rejected = 32;
            DateTime earlier = DateTime.UtcNow.AddMinutes(-1);
            db.TaskItems.AddRange(Enumerable.Range(0, rejected).Select(index => new TaskItem
            {
                TaskListId = task.TaskListId, Title = $"Pending reminder {index}", ReminderAt = earlier, ReminderEnabled = true,
            }));
            await db.SaveChangesAsync();

            using CancellationTokenSource timeout = new(TimeSpan.FromSeconds(15));
            IScheduler scheduler = await app.Services.GetRequiredService<ISchedulerFactory>().GetScheduler(timeout.Token);
            JobKey job = new(nameof(TaskReminderJob));
            foreach (ITrigger trigger in await scheduler.GetTriggersOfJob(job, timeout.Token))
            {
                await scheduler.PauseTrigger(trigger.Key, timeout.Token);
            }
            for (int i = 0; i < rejected; i++)
            {
                await transport.Responses.Writer.WriteAsync(HttpStatusCode.BadRequest, timeout.Token);
            }
            await transport.Responses.Writer.WriteAsync(HttpStatusCode.Created, timeout.Token);
            await scheduler.TriggerJob(job, timeout.Token);
            for (int i = 0; i < rejected; i++)
            {
                Assert.That(await transport.Requests.Reader.ReadAsync(timeout.Token), Is.True);
            }
            while ((await scheduler.GetCurrentlyExecutingJobs(timeout.Token)).Any(context => context.JobDetail.Key.Equals(job)))
            {
                await Task.Delay(TimeSpan.FromMilliseconds(25), timeout.Token);
            }
            Assert.That(transport.Requests.Reader.TryPeek(out _), Is.False);

            await scheduler.TriggerJob(job, timeout.Token);
            Assert.That(await transport.Requests.Reader.ReadAsync(timeout.Token), Is.True);
            while (await db.TaskItems.AnyAsync(item => item.Id == created.Id && item.ReminderDeliveredAt == null, timeout.Token))
            {
                await Task.Delay(TimeSpan.FromMilliseconds(100), timeout.Token);
            }
            Assert.That(await db.TaskItems.CountAsync(item => item.ReminderEnabled == true && item.ReminderDeliveredAt == null), Is.EqualTo(rejected + 2));
            TaskItemSummaryDto sent = (await browser.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?taskId={created.Id}"))!.Single();
            Assert.That(sent.ReminderEnabled, Is.False);
            Assert.That(transport.Requests.Reader.TryPeek(out _), Is.False);
        }

        private static async Task<string> GetRequestTokenAsync(HttpClient browser)
        {
            JsonElement session = await browser.GetFromJsonAsync<JsonElement>("/api/auth/session");
            return session.GetProperty("requestToken").GetString()!;
        }

        private static async Task<HttpResponseMessage> SendAsync(HttpClient browser, HttpMethod method, string path, string token, object? body = null)
        {
            using HttpRequestMessage request = new(method, path);
            if (body is not null)
            {
                request.Content = JsonContent.Create(body);
            }
            request.Headers.Add("X-CSRF-Token", token);
            return await browser.SendAsync(request);
        }
    }
}
