// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using NUnit.Framework;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Tusklet.Server;
using Tusklet.Server.Models.Dto;
using Tusklet.Server.Database;

namespace Tusklet.Tests
{
    public partial class AccountTests
    {
        [Test]
        public async Task InvitedAccountsJoinOnceAndLoseAccessWhenRemoved()
        {
            await using TuskletFactory factory = new();
            await using WebApplicationFactory<Program> app = EnableDemoMode(factory);
            using HttpClient owner = factory.CreateBrowser(app);
            using HttpClient member = factory.CreateBrowser(app);
            using HttpClient other = factory.CreateBrowser(app);
            JsonElement ownerSession = await DemoAccountAsync(owner, "owner");
            using HttpResponseMessage list = await SendAsync(owner, ownerSession, HttpMethod.Post, "/api/tasks/lists", new { name = "Shopping" });
            Guid listId = (await list.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
            string listUrl = $"/api/tasks/lists/{listId}";
            using HttpResponseMessage invite = await SendAsync(owner, ownerSession, HttpMethod.Post, $"{listUrl}/invitations");
            string? token = (await invite.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString();
            Assert.That(token, Does.Match("^[A-Za-z0-9_-]{8}$"));
            string inviteUrl = $"/api/tasks/invitations/{token}";
            using HttpResponseMessage anonymous = await member.GetAsync(inviteUrl);
            Assert.That(anonymous.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            JsonElement memberSession = await DemoAccountAsync(member, "member");
            Guid memberId = memberSession.GetProperty("user").GetProperty("id").GetGuid();

            InvitedListDto? preview = await member.GetFromJsonAsync<InvitedListDto>(inviteUrl);
            Assert.That(preview?.Name, Is.EqualTo("Shopping"));
            Assert.That((await member.GetFromJsonAsync<TaskListSummaryDto[]>("/api/tasks/lists"))!
                .Any(list => list.Id == listId), Is.False);
            using HttpResponseMessage join = await SendAsync(member, memberSession, HttpMethod.Post, inviteUrl);
            Assert.That(join.StatusCode, Is.EqualTo(HttpStatusCode.OK));
            JsonElement otherSession = await DemoAccountAsync(other, "other");
            using HttpResponseMessage used = await SendAsync(other, otherSession, HttpMethod.Post, inviteUrl);
            Assert.That(used.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
            TaskListSummaryDto[]? lists = await member.GetFromJsonAsync<TaskListSummaryDto[]>("/api/tasks/lists");
            TaskListSummaryDto joined = lists!.Single(list => list.Id == listId);
            Assert.That(joined.IsMember, Is.True);
            Assert.That(joined.Icon, Is.Null);
            const string setting = "/api/auth/preferences/defaultTaskListId";
            using HttpResponseMessage memberDefault = await SendAsync(member, memberSession, HttpMethod.Put, setting, new { value = listId.ToString() });
            using HttpResponseMessage ownerDefault = await SendAsync(owner, ownerSession, HttpMethod.Put, setting, new { value = listId.ToString() });
            Assert.That(memberDefault.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            Assert.That(ownerDefault.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));

            using HttpResponseMessage setIcon = await SendAsync(owner, ownerSession, HttpMethod.Put, $"{listUrl}/icon", new { icon = "Pig" });
            using HttpResponseMessage badIcon = await SendAsync(owner, ownerSession, HttpMethod.Put, $"{listUrl}/icon", new { icon = short.MaxValue });
            using HttpResponseMessage missingIcon = await SendAsync(owner, ownerSession, HttpMethod.Put, $"{listUrl}/icon", new { });
            using HttpResponseMessage memberIcon = await SendAsync(member, memberSession, HttpMethod.Put, $"{listUrl}/icon", new { icon = "Code" });
            TaskListSummaryDto[]? decorated = await member.GetFromJsonAsync<TaskListSummaryDto[]>("/api/tasks/lists");
            using (Assert.EnterMultipleScope())
            {
                Assert.That(setIcon.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
                Assert.That(badIcon.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
                Assert.That(missingIcon.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
                Assert.That(memberIcon.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
                Assert.That(decorated!.Single(list => list.Id == listId).Icon, Is.EqualTo(TaskListIcon.Pig));
            }
            using HttpResponseMessage clearIcon = await SendAsync(owner, ownerSession, HttpMethod.Put, $"{listUrl}/icon", new { icon = (string?)null });
            Assert.That(clearIcon.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            Assert.That((await member.GetFromJsonAsync<TaskListSummaryDto[]>("/api/tasks/lists"))!
                .Single(list => list.Id == listId).Icon, Is.Null);

            using HttpResponseMessage invalidColor = await SendAsync(owner, ownerSession, HttpMethod.Put, $"{listUrl}/color", new { color = 0x1000000 });
            using HttpResponseMessage memberColor = await SendAsync(member, memberSession, HttpMethod.Put, $"{listUrl}/color", new { color = 0xACCBF4 });
            using HttpResponseMessage setColor = await SendAsync(owner, ownerSession, HttpMethod.Put, $"{listUrl}/color", new { color = 0 });
            Assert.Multiple(() =>
            {
                Assert.That(invalidColor.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
                Assert.That(memberColor.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
                Assert.That(setColor.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            });
            Assert.That((await member.GetFromJsonAsync<TaskListSummaryDto[]>("/api/tasks/lists"))!
                .Single(list => list.Id == listId).Color, Is.EqualTo(0));
            using HttpResponseMessage clearColor = await SendAsync(owner, ownerSession, HttpMethod.Put, $"{listUrl}/color", new { color = (int?)null });
            Assert.That(clearColor.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            Assert.That((await member.GetFromJsonAsync<TaskListSummaryDto[]>("/api/tasks/lists"))!
                .Single(list => list.Id == listId).Color, Is.Null);

            using HttpResponseMessage add = await SendAsync(member, memberSession, HttpMethod.Post, "/api/tasks",
                new { listId, title = "Milk" });
            Assert.That(add.StatusCode, Is.EqualTo(HttpStatusCode.Created));
            TaskItemSummaryDto[]? tasks = await owner.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={listId}");
            Guid taskId = tasks!.Single().Id;
            string taskUrl = $"/api/tasks/{taskId}";
            string taskQuery = $"/api/tasks?taskId={taskId}";
            Assert.That(await member.GetFromJsonAsync<TaskItemSummaryDto[]>(taskQuery), Has.Length.EqualTo(1));
            await using AsyncServiceScope scope = app.Services.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            TaskAttachment file = new() { TaskItemId = taskId, FileName = "list.txt", ContentType = "text/plain", Content = [1, 2] };
            db.TaskAttachments.Add(file);
            await db.SaveChangesAsync();
            string download = $"{taskUrl}/attachments/{file.Id}";
            Assert.That(await member.GetByteArrayAsync(download), Is.EqualTo(file.Content));
            DateTimeOffset at = new(2035, 4, 1, 9, 0, 0, TimeSpan.Zero);
            using HttpResponseMessage schedule = await SendAsync(owner, ownerSession, HttpMethod.Patch, taskUrl,
                new { reminder = new { at, timeZone = "UTC" } });
            Assert.That(schedule.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            Assert.That((await member.GetFromJsonAsync<TaskItemSummaryDto[]>(taskQuery))!.Single().ReminderAt, Is.Null);
            using HttpResponseMessage personal = await SendAsync(member, memberSession, HttpMethod.Patch, taskUrl,
                new { reminder = new { at = at.AddHours(1), timeZone = "UTC" } });
            Assert.That(personal.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            Assert.That((await member.GetFromJsonAsync<TaskItemSummaryDto[]>(taskQuery))!.Single().ReminderAt, Is.EqualTo(at.AddHours(1).UtcDateTime));
            using HttpResponseMessage disable = await SendAsync(member, memberSession, HttpMethod.Patch, taskUrl,
                new { reminder = new { at = (DateTimeOffset?)null } });
            Assert.That(disable.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            TaskItemSummaryDto original = (await owner.GetFromJsonAsync<TaskItemSummaryDto[]>(taskQuery))!.Single();
            Assert.That(original.ReminderEnabled, Is.True);
            Assert.That(original.ReminderAt, Is.EqualTo(at.UtcDateTime));
            using HttpResponseMessage edit = await SendAsync(member, memberSession, HttpMethod.Patch, taskUrl, new { note = "Two bottles" });
            Assert.That(edit.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage step = await SendAsync(member, memberSession, HttpMethod.Post, $"{taskUrl}/steps", new { title = "Check stock" });
            Assert.That(step.StatusCode, Is.EqualTo(HttpStatusCode.Created));
            using HttpResponseMessage ownTask = await SendAsync(member, memberSession, HttpMethod.Post, "/api/tasks", new { title = "Private" });
            Assert.That(ownTask.StatusCode, Is.EqualTo(HttpStatusCode.Created));
            Guid inbox = (await ownTask.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("listId").GetGuid();
            using HttpResponseMessage move = await SendAsync(member, memberSession, HttpMethod.Patch, taskUrl, new { listId = inbox });
            using HttpResponseMessage shareInbox = await SendAsync(member, memberSession, HttpMethod.Post, $"/api/tasks/lists/{inbox}/invitations");
            using HttpResponseMessage delegateInvite = await SendAsync(member, memberSession, HttpMethod.Post, $"{listUrl}/invitations");
            using HttpResponseMessage memberReorder = await SendAsync(member, memberSession, HttpMethod.Put, $"{listUrl}/position",
                new { targetId = inbox, before = true });
            Assert.That(shareInbox.StatusCode, Is.EqualTo(HttpStatusCode.OK));
            Assert.That(new[] { move.StatusCode, delegateInvite.StatusCode, memberReorder.StatusCode },
                Is.All.EqualTo(HttpStatusCode.NotFound));
            using HttpResponseMessage remove = await SendAsync(owner, ownerSession, HttpMethod.Delete, $"{listUrl}/members/{memberId}");
            Assert.That(remove.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage blocked = await SendAsync(member, memberSession, HttpMethod.Patch, taskUrl, new { note = "Changed" });
            Assert.That(blocked.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
            using HttpResponseMessage blockedFile = await member.GetAsync(download);
            Assert.That(blockedFile.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
            Assert.That(await member.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={listId}"), Is.Empty);
            Assert.That(await member.GetFromJsonAsync<TaskItemSummaryDto[]>(taskQuery), Is.Empty);

            using HttpResponseMessage secondInvite = await SendAsync(owner, ownerSession, HttpMethod.Post, $"{listUrl}/invitations");
            string? secondToken = (await secondInvite.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString();
            using HttpResponseMessage revoke = await SendAsync(owner, ownerSession, HttpMethod.Delete, $"{listUrl}/invitations");
            using HttpResponseMessage revoked = await SendAsync(member, memberSession, HttpMethod.Post, $"/api/tasks/invitations/{secondToken}");
            Assert.That(revoke.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            Assert.That(revoked.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
        }

        [Test]
        public async Task InvitationCanBeClaimedByOnlyOneAccountAndExpires()
        {
            await using TuskletFactory factory = new();
            await using WebApplicationFactory<Program> app = EnableDemoMode(factory);
            using HttpClient owner = factory.CreateBrowser(app);
            using HttpClient first = factory.CreateBrowser(app);
            using HttpClient second = factory.CreateBrowser(app);
            JsonElement ownerSession = await DemoAccountAsync(owner, "owner");
            JsonElement firstSession = await DemoAccountAsync(first, "first");
            JsonElement secondSession = await DemoAccountAsync(second, "second");
            using HttpResponseMessage list = await SendAsync(owner, ownerSession, HttpMethod.Post, "/api/tasks/lists", new { name = "Projects" });
            Guid listId = (await list.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
            string createPath = $"/api/tasks/lists/{listId}/invitations";
            using HttpResponseMessage issued = await SendAsync(owner, ownerSession, HttpMethod.Post, createPath);
            CreatedInvitationDto link = (await issued.Content.ReadFromJsonAsync<CreatedInvitationDto>())!;
            string path = $"/api/tasks/invitations/{link.Token}";
            HttpResponseMessage[] claims = await Task.WhenAll(SendAsync(first, firstSession, HttpMethod.Post, path),
                SendAsync(second, secondSession, HttpMethod.Post, path));
            using HttpResponseMessage firstClaim = claims[0];
            using HttpResponseMessage secondClaim = claims[1];
            Assert.That(claims.Select(claim => claim.StatusCode), Is.EquivalentTo(new[] { HttpStatusCode.OK, HttpStatusCode.NotFound }));
            HttpClient winner = firstClaim.IsSuccessStatusCode ? first : second;
            JsonElement session = firstClaim.IsSuccessStatusCode ? firstSession : secondSession;
            Guid userId = session.GetProperty("user").GetProperty("id").GetGuid();
            using HttpResponseMessage leave = await SendAsync(winner, session, HttpMethod.Delete, $"/api/tasks/lists/{listId}/members/{userId}");
            Assert.That(leave.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            Assert.That((await winner.GetFromJsonAsync<TaskListSummaryDto[]>("/api/tasks/lists"))!
                .Any(list => list.Id == listId), Is.False);

            using HttpResponseMessage issuedAgain = await SendAsync(owner, ownerSession, HttpMethod.Post, createPath);
            CreatedInvitationDto expired = (await issuedAgain.Content.ReadFromJsonAsync<CreatedInvitationDto>())!;
            await using AsyncServiceScope scope = app.Services.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            TaskListInvitation invite = await db.TaskListInvitations.SingleAsync();
            invite.ExpiresAt = DateTime.UtcNow.AddMinutes(-1);
            await db.SaveChangesAsync();
            using HttpResponseMessage late = await SendAsync(winner, session, HttpMethod.Post, $"/api/tasks/invitations/{expired.Token}");
            Assert.That(late.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
            Assert.That(await db.TaskListMembers.AnyAsync(), Is.False);
        }

        [Test]
        public async Task PreviouslyIssuedInvitationCanStillBeAccepted()
        {
            await using TuskletFactory factory = new();
            await using WebApplicationFactory<Program> app = EnableDemoMode(factory);
            using HttpClient owner = factory.CreateBrowser(app);
            using HttpClient member = factory.CreateBrowser(app);
            JsonElement ownerSession = await DemoAccountAsync(owner, "owner");
            JsonElement memberSession = await DemoAccountAsync(member, "member");
            using HttpResponseMessage list = await SendAsync(owner, ownerSession, HttpMethod.Post, "/api/tasks/lists", new { name = "Projects" });
            Guid listId = (await list.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
            string token = Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(32));
            await using AsyncServiceScope scope = app.Services.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            db.TaskListInvitations.Add(new TaskListInvitation
            {
                TaskListId = listId,
                TokenHash = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(token))),
                ExpiresAt = DateTime.UtcNow.AddDays(1),
            });
            await db.SaveChangesAsync();

            string inviteUrl = $"/api/tasks/invitations/{token}";
            InvitedListDto? preview = await member.GetFromJsonAsync<InvitedListDto>(inviteUrl);
            using HttpResponseMessage join = await SendAsync(member, memberSession, HttpMethod.Post, inviteUrl);
            using (Assert.EnterMultipleScope())
            {
                Assert.That(preview?.Name, Is.EqualTo("Projects"));
                Assert.That(join.StatusCode, Is.EqualTo(HttpStatusCode.OK));
            }
        }

        [Test]
        public async Task InvitationPreviewAndJoinShareAnAccountRateLimit()
        {
            await using TuskletFactory factory = new();
            await using WebApplicationFactory<Program> app = EnableDemoMode(factory);
            using HttpClient first = factory.CreateBrowser(app);
            using HttpClient second = factory.CreateBrowser(app);
            JsonElement firstSession = await DemoAccountAsync(first, "first");
            await DemoAccountAsync(second, "second");
            const string path = "/api/tasks/invitations/AAAAAAAA";
            for (int attempt = 0; attempt < 20; attempt++)
            {
                using HttpResponseMessage preview = await first.GetAsync(path);
                Assert.That(preview.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
            }
            using HttpResponseMessage blocked = await SendAsync(first, firstSession, HttpMethod.Post, path);
            using HttpResponseMessage unrelated = await second.GetAsync(path);
            using (Assert.EnterMultipleScope())
            {
                Assert.That(blocked.StatusCode, Is.EqualTo(HttpStatusCode.TooManyRequests));
                Assert.That(unrelated.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
            }
        }

        private static async Task<JsonElement> DemoAccountAsync(HttpClient client, string name)
        {
            using HttpResponseMessage login = await SendAsync(client, await SessionAsync(client), HttpMethod.Post, "/api/auth/login",
                new { username = name, password = "test-password" });
            login.EnsureSuccessStatusCode();
            return await SessionAsync(client);
        }
    }
}
