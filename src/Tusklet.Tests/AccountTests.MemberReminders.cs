// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using NUnit.Framework;
using Quartz;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Tusklet.Server;
using Tusklet.Server.Database;
using Tusklet.Server.Jobs;
using Tusklet.Server.Models.Dto;

namespace Tusklet.Tests
{
    public partial class AccountTests
    {
        [Test]
        public async Task SharedReminderReachesOnlyItsSubscriberAndDoesNotFollowAPrivateMove()
        {
            await using TuskletFactory factory = new();
            using TestPushService transport = new(taskReminder: true);
            await using WebApplicationFactory<Program> demo = EnableDemoMode(factory);
            await using WebApplicationFactory<Program> app = demo.WithWebHostBuilder(builder =>
                builder.ConfigureTestServices(services => services.AddHttpClient("WebPushSender")
                    .ConfigurePrimaryHttpMessageHandler(() => transport)));
            using HttpClient owner = factory.CreateBrowser(app);
            using HttpClient member = factory.CreateBrowser(app);
            JsonElement ownerSession = await DemoAccountAsync(owner, "owner");
            JsonElement memberSession = await DemoAccountAsync(member, "member");
            using HttpResponseMessage create = await SendAsync(owner, ownerSession, HttpMethod.Post, "/api/tasks/lists", new { name = "Library" });
            Guid listId = (await create.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
            using HttpResponseMessage invite = await SendAsync(owner, ownerSession, HttpMethod.Post, $"/api/tasks/lists/{listId}/invitations");
            string? token = (await invite.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString();
            using HttpResponseMessage join = await SendAsync(member, memberSession, HttpMethod.Post, $"/api/tasks/invitations/{token}");
            join.EnsureSuccessStatusCode();
            using HttpResponseMessage add = await SendAsync(owner, ownerSession, HttpMethod.Post, "/api/tasks", new { listId, title = "Return books" });
            add.EnsureSuccessStatusCode();
            TaskItemSummaryDto task = (await owner.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={listId}"))!.Single();
            string path = $"/api/tasks/{task.Id}";
            using HttpResponseMessage schedule = await SendAsync(member, memberSession, HttpMethod.Patch, path,
                new { reminder = new { at = DateTimeOffset.UtcNow.AddDays(1), timeZone = "UTC" } });
            schedule.EnsureSuccessStatusCode();
            using HttpResponseMessage second = await SendAsync(owner, ownerSession, HttpMethod.Post, "/api/tasks/lists", new { name = "Books" });
            Guid sharedId = (await second.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
            using HttpResponseMessage secondInvite = await SendAsync(owner, ownerSession, HttpMethod.Post, $"/api/tasks/lists/{sharedId}/invitations");
            string? secondToken = (await secondInvite.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString();
            using HttpResponseMessage accept = await SendAsync(member, memberSession, HttpMethod.Post, $"/api/tasks/invitations/{secondToken}");
            accept.EnsureSuccessStatusCode();
            DateTime? scheduledAt = (await member.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?taskId={task.Id}"))!.Single().ReminderAt;
            Assert.That(scheduledAt, Is.Not.Null);
            foreach (Guid destination in new[] { sharedId, listId })
            {
                using HttpResponseMessage transfer = await SendAsync(owner, ownerSession, HttpMethod.Patch, path, new { listId = destination });
                transfer.EnsureSuccessStatusCode();
                TaskItemSummaryDto moved = (await member.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={destination}"))!.Single();
                Assert.That(moved.ReminderAt, Is.EqualTo(scheduledAt));
            }
            using HttpResponseMessage remove = await SendAsync(owner, ownerSession, HttpMethod.Delete,
                $"/api/tasks/lists/{listId}?moveToListId={sharedId}");
            remove.EnsureSuccessStatusCode();
            TaskItemSummaryDto transferred = (await member.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={sharedId}"))!.Single();
            Assert.That(transferred.ReminderAt, Is.EqualTo(scheduledAt));
            await SubscribePushAsync(owner, ownerSession, "owner");
            await SubscribePushAsync(member, memberSession, "member");
            await using AsyncServiceScope scope = app.Services.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            TaskMemberReminder reminder = await db.TaskMemberReminders.SingleAsync();
            reminder.At = DateTime.UtcNow.AddSeconds(-1);
            await db.SaveChangesAsync();
            using CancellationTokenSource timeout = new(TimeSpan.FromSeconds(15));
            IScheduler scheduler = await app.Services.GetRequiredService<ISchedulerFactory>().GetScheduler(timeout.Token);
            await transport.Responses.Writer.WriteAsync(HttpStatusCode.Created, timeout.Token);
            await scheduler.TriggerJob(new JobKey(nameof(TaskReminderJob)), timeout.Token);
            Assert.That(await transport.Destinations.Reader.ReadAsync(timeout.Token), Is.EqualTo("/member"));
            Assert.That(await transport.Requests.Reader.ReadAsync(timeout.Token), Is.True);
            while (await db.TaskMemberReminders.AnyAsync(item => item.DeliveredAt == null, timeout.Token))
            {
                await Task.Delay(100, timeout.Token);
            }
            Assert.That(transport.Destinations.Reader.TryPeek(out _), Is.False);
            Guid target = (await owner.GetFromJsonAsync<TaskListSummaryDto[]>("/api/tasks/lists"))!.First(list => !list.IsShared).Id;
            using HttpResponseMessage move = await SendAsync(owner, ownerSession, HttpMethod.Patch, path, new { listId = target });
            move.EnsureSuccessStatusCode();
            Assert.That(await db.TaskMemberReminders.AnyAsync(), Is.False);
        }
    }
}
