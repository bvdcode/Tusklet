// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using NUnit.Framework;
using System.Net.Http.Json;
using System.Text.Json;
using Tusklet.Server;
using Tusklet.Server.Models.Dto;

namespace Tusklet.Tests
{
    public partial class AccountTests
    {
        [Test]
        public async Task SharedTaskPushesReachOtherParticipantsAndRespectNotificationPreferences()
        {
            await using TuskletFactory factory = new();
            using TestPushService transport = new() { MatchTopic = topic => topic.Length == 32
                && (topic.StartsWith("new-", StringComparison.Ordinal) || topic.StartsWith("done-", StringComparison.Ordinal)) };
            await using WebApplicationFactory<Program> demo = EnableDemoMode(factory);
            await using WebApplicationFactory<Program> app = demo.WithWebHostBuilder(builder =>
                builder.ConfigureTestServices(services => services.AddHttpClient("WebPushSender")
                    .ConfigurePrimaryHttpMessageHandler(() => transport)));
            using HttpClient owner = factory.CreateBrowser(app);
            using HttpClient ownerOtherDevice = factory.CreateBrowser(app);
            using HttpClient member = factory.CreateBrowser(app);
            using HttpClient muted = factory.CreateBrowser(app);
            using HttpClient outsider = factory.CreateBrowser(app);
            JsonElement ownerSession = await DemoAccountAsync(owner, "owner");
            JsonElement ownerOtherSession = await DemoAccountAsync(ownerOtherDevice, "owner");
            JsonElement memberSession = await DemoAccountAsync(member, "member");
            JsonElement mutedSession = await DemoAccountAsync(muted, "muted");
            JsonElement outsiderSession = await DemoAccountAsync(outsider, "outsider");

            using HttpResponseMessage createList = await SendAsync(owner, ownerSession, HttpMethod.Post, "/api/tasks/lists", new { name = "Shopping" });
            createList.EnsureSuccessStatusCode();
            Guid listId = (await createList.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
            await JoinListAsync(member, memberSession);
            await JoinListAsync(muted, mutedSession);

            await SubscribePushAsync(owner, ownerSession, "owner-origin");
            await SubscribePushAsync(ownerOtherDevice, ownerOtherSession, "owner-other");
            await SubscribePushAsync(member, memberSession, "member");
            await SubscribePushAsync(muted, mutedSession, "muted");
            await SubscribePushAsync(outsider, outsiderSession, "outsider");

            using CancellationTokenSource timeout = new(TimeSpan.FromSeconds(20));
            using HttpResponseMessage personal = await SendAsync(owner, ownerSession, HttpMethod.Post, "/api/tasks", new { title = "Private" });
            personal.EnsureSuccessStatusCode();
            using HttpResponseMessage milk = await SendAsync(owner, ownerSession, HttpMethod.Post, "/api/tasks", new { title = "Milk", listId });
            milk.EnsureSuccessStatusCode();
            await AssertPushDestinationsAsync(transport, timeout.Token, ["/member", "/muted"]);

            using HttpResponseMessage stopAdditions = await SendAsync(muted, mutedSession, HttpMethod.Put,
                "/api/auth/preferences/sharedTaskAddedNotifications", new { value = "off" });
            using HttpResponseMessage stopCompletions = await SendAsync(muted, mutedSession, HttpMethod.Put,
                "/api/auth/preferences/taskCompletedNotifications", new { value = "off" });
            stopAdditions.EnsureSuccessStatusCode();
            stopCompletions.EnsureSuccessStatusCode();
            using HttpResponseMessage bread = await SendAsync(owner, ownerSession, HttpMethod.Post, "/api/tasks", new { title = "Bread", listId });
            bread.EnsureSuccessStatusCode();
            await AssertPushDestinationsAsync(transport, timeout.Token, ["/member"]);

            TaskItemSummaryDto[] shared = (await muted.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={listId}"))!;
            TaskItemSummaryDto breadTask = shared.Single(task => task.Title == "Bread");
            using HttpResponseMessage complete = await SendAsync(owner, ownerSession, HttpMethod.Put,
                $"/api/tasks/{breadTask.Id}/completion", new { isCompleted = true });
            complete.EnsureSuccessStatusCode();
            await AssertPushDestinationsAsync(transport, timeout.Token, ["/member", "/owner-other"]);

            using HttpResponseMessage apples = await SendAsync(member, memberSession, HttpMethod.Post, "/api/tasks", new { title = "Apples", listId });
            apples.EnsureSuccessStatusCode();
            await AssertPushDestinationsAsync(transport, timeout.Token, ["/owner-origin", "/owner-other"]);

            async Task JoinListAsync(HttpClient guest, JsonElement session)
            {
                using HttpResponseMessage invitation = await SendAsync(owner, ownerSession, HttpMethod.Post, $"/api/tasks/lists/{listId}/invitations");
                invitation.EnsureSuccessStatusCode();
                string token = (await invitation.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;
                using HttpResponseMessage join = await SendAsync(guest, session, HttpMethod.Post, $"/api/tasks/invitations/{token}");
                join.EnsureSuccessStatusCode();
            }
        }
    }
}
