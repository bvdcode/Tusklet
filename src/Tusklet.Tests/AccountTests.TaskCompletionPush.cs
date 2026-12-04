// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.DependencyInjection;
using NUnit.Framework;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using Tusklet.Server;
using Tusklet.Server.Models.Dto;

namespace Tusklet.Tests
{
    public partial class AccountTests
    {
        [Test]
        public async Task CompletionRecordsTheActorAndNotifiesListMembersAndTheActorsOtherDevices()
        {
            await using TuskletFactory factory = new();
            using TestPushService transport = new();
            await using WebApplicationFactory<Program> demo = EnableDemoMode(factory);
            await using WebApplicationFactory<Program> app = demo.WithWebHostBuilder(builder =>
                builder.ConfigureTestServices(services => services.AddHttpClient("WebPushSender")
                    .ConfigurePrimaryHttpMessageHandler(() => transport)));
            using HttpClient owner = factory.CreateBrowser(app);
            using HttpClient member = factory.CreateBrowser(app);
            using HttpClient memberOtherDevice = factory.CreateBrowser(app);
            using HttpClient outsider = factory.CreateBrowser(app);
            JsonElement ownerSession = await DemoAccountAsync(owner, "owner");
            JsonElement memberSession = await DemoAccountAsync(member, "member");
            JsonElement memberOtherSession = await DemoAccountAsync(memberOtherDevice, "member");
            JsonElement outsiderSession = await DemoAccountAsync(outsider, "outsider");

            using HttpResponseMessage list = await SendAsync(owner, ownerSession, HttpMethod.Post, "/api/tasks/lists", new { name = "Shared" });
            list.EnsureSuccessStatusCode();
            Guid listId = (await list.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
            using HttpResponseMessage invitation = await SendAsync(owner, ownerSession, HttpMethod.Post, $"/api/tasks/lists/{listId}/invitations");
            invitation.EnsureSuccessStatusCode();
            string token = (await invitation.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;
            using HttpResponseMessage joined = await SendAsync(member, memberSession, HttpMethod.Post, $"/api/tasks/invitations/{token}");
            joined.EnsureSuccessStatusCode();

            await SubscribeForCompletionAsync(owner, ownerSession, "list-owner");
            await SubscribeForCompletionAsync(member, memberSession, "member-origin");
            await SubscribeForCompletionAsync(memberOtherDevice, memberOtherSession, "member-other");
            await SubscribeForCompletionAsync(outsider, outsiderSession, "unrelated");

            using HttpResponseMessage created = await SendAsync(owner, ownerSession, HttpMethod.Post, "/api/tasks", new { title = "Write the summary", listId });
            created.EnsureSuccessStatusCode();
            Guid taskId = (await owner.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={listId}"))!.Single().Id;
            string taskPath = $"/api/tasks/{taskId}";
            transport.ExpectedTopic = $"done-{taskId:N}"[..32];
            using CancellationTokenSource timeout = new(TimeSpan.FromSeconds(15));

            using HttpResponseMessage complete = await SendAsync(member, memberSession, HttpMethod.Put, taskPath + "/completion", new { isCompleted = true });
            Assert.That(complete.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            await AssertCompletionDestinationsAsync(transport, timeout.Token, ["/list-owner", "/member-other"]);
            TaskItemSummaryDto completed = (await owner.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={listId}"))!.Single();
            Assert.That(completed.CompletedBy, Is.EqualTo("member"));
            Assert.That(completed.CompletedAt, Is.Not.Null);

            using HttpResponseMessage repeated = await SendAsync(member, memberSession, HttpMethod.Put, taskPath + "/completion", new { isCompleted = true });
            Assert.That(repeated.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage reopen = await SendAsync(owner, ownerSession, HttpMethod.Put, taskPath + "/completion", new { isCompleted = false });
            Assert.That(reopen.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            TaskItemSummaryDto reopened = (await member.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={listId}"))!.Single();
            Assert.That(reopened.CompletedBy, Is.Null);

            using HttpResponseMessage step = await SendAsync(owner, ownerSession, HttpMethod.Post, taskPath + "/steps", new { title = "Review it" });
            step.EnsureSuccessStatusCode();
            Guid stepId = (await step.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
            using HttpResponseMessage lastStep = await SendAsync(owner, ownerSession, HttpMethod.Put, $"{taskPath}/steps/{stepId}/completion", new { isCompleted = true });
            Assert.That(lastStep.StatusCode, Is.EqualTo(HttpStatusCode.OK));
            await AssertCompletionDestinationsAsync(transport, timeout.Token, ["/member-origin", "/member-other"]);
            TaskItemSummaryDto finished = (await member.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={listId}"))!.Single();
            Assert.That(finished.CompletedBy, Is.EqualTo("owner"));

            using HttpResponseMessage personal = await SendAsync(member, memberSession, HttpMethod.Post, "/api/tasks", new { title = "Personal task" });
            personal.EnsureSuccessStatusCode();
            Guid personalListId = (await personal.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("listId").GetGuid();
            Guid personalId = (await member.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={personalListId}"))!
                .Single(item => item.Title == "Personal task").Id;
            transport.ExpectedTopic = $"done-{personalId:N}"[..32];
            using HttpResponseMessage finishPersonal = await SendAsync(member, memberSession, HttpMethod.Put,
                $"/api/tasks/{personalId}/completion", new { isCompleted = true });
            Assert.That(finishPersonal.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            await AssertCompletionDestinationsAsync(transport, timeout.Token, ["/member-other"]);
        }

        private static async Task SubscribeForCompletionAsync(HttpClient browser, JsonElement session, string device)
        {
            using ECDiffieHellman key = ECDiffieHellman.Create(ECCurve.NamedCurves.nistP256);
            ECPoint point = key.ExportParameters(false).Q;
            string publicKey = WebEncoders.Base64UrlEncode([4, .. point.X!, .. point.Y!]);
            string authSecret = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(16));
            using HttpResponseMessage subscribed = await SendAsync(browser, session, HttpMethod.Put, "/api/push",
                new { endpoint = $"https://fcm.googleapis.com/{device}", publicKey, authSecret });
            Assert.That(subscribed.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
        }

        private static async Task AssertCompletionDestinationsAsync(TestPushService transport, CancellationToken ct, string[] expected)
        {
            List<string> actual = [];
            for (int i = 0; i < expected.Length; i++)
            {
                Assert.That(await transport.Requests.Reader.ReadAsync(ct), Is.True);
                actual.Add(await transport.Destinations.Reader.ReadAsync(ct));
                await transport.Responses.Writer.WriteAsync(HttpStatusCode.Created, ct);
            }
            Assert.That(actual, Is.EquivalentTo(expected));
            Assert.That(transport.Destinations.Reader.TryPeek(out _), Is.False);
        }
    }
}
