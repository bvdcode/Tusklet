// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using NUnit.Framework;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Tusklet.Server.Models.Dto;

namespace Tusklet.Tests
{
    public partial class TaskWorkspaceTests
    {
        [Test]
        public async Task DefaultTaskListAppliesOnlyWhenNoDestinationIsSpecified()
        {
            await using TuskletFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            using HttpResponseMessage setup = await SendAsync(browser, HttpMethod.Post, "/api/auth/setup", await GetRequestTokenAsync(browser),
                new { username = "lists-admin", password = "local-test-passphrase" });
            setup.EnsureSuccessStatusCode();
            string token = await GetRequestTokenAsync(browser);
            Guid ownerId = (await browser.GetFromJsonAsync<JsonElement>("/api/auth/session")).GetProperty("user").GetProperty("id").GetGuid();
            const string setting = "/api/auth/preferences/defaultTaskListId";
            using HttpResponseMessage main = await SendAsync(browser, HttpMethod.Post, "/api/tasks/lists", token, new { name = "Main" });
            using HttpResponseMessage work = await SendAsync(browser, HttpMethod.Post, "/api/tasks/lists", token, new { name = "Work" });
            Guid mainId = (await main.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
            Guid workId = (await work.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

            async Task<Guid> CreateAsync(Guid? listId = null)
            {
                using HttpResponseMessage created = await SendAsync(browser, HttpMethod.Post, "/api/tasks", token, new { title = "Review notes", listId });
                created.EnsureSuccessStatusCode();
                return (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("listId").GetGuid();
            }

            using HttpResponseMessage invalid = await SendAsync(browser, HttpMethod.Put, setting, token, new { value = Guid.NewGuid().ToString() });
            Assert.That(invalid.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            using HttpResponseMessage saved = await SendAsync(browser, HttpMethod.Put, setting, token, new { value = mainId.ToString() });
            saved.EnsureSuccessStatusCode();
            using HttpResponseMessage filter = await SendAsync(browser, HttpMethod.Put, "/api/auth/preferences/taskListId", token, new { value = workId.ToString() });
            filter.EnsureSuccessStatusCode();
            Assert.That(await CreateAsync(), Is.EqualTo(mainId));
            Assert.That(await CreateAsync(workId), Is.EqualTo(workId));
            Assert.That(await CreateAsync(ownerId), Is.EqualTo(ownerId));
            using HttpResponseMessage clear = await SendAsync(browser, HttpMethod.Put, setting, token, new { value = "" });
            clear.EnsureSuccessStatusCode();
            Assert.That(await CreateAsync(), Is.EqualTo(ownerId));

            using HttpResponseMessage restore = await SendAsync(browser, HttpMethod.Put, setting, token, new { value = mainId.ToString() });
            restore.EnsureSuccessStatusCode();
            using HttpResponseMessage delete = await SendAsync(browser, HttpMethod.Delete, $"/api/tasks/lists/{mainId}?moveToListId={workId}", token);
            delete.EnsureSuccessStatusCode();
            Assert.That(await CreateAsync(), Is.EqualTo(ownerId));
        }

        [Test]
        public async Task TasksCanBeCreatedAndKeptWithoutAList()
        {
            await using TuskletFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            string initialToken = await GetRequestTokenAsync(browser);
            using HttpResponseMessage setup = await SendAsync(browser, HttpMethod.Post, "/api/auth/setup", initialToken,
                new { username = "unlisted-admin", password = "local-test-passphrase" });
            setup.EnsureSuccessStatusCode();
            string token = await GetRequestTokenAsync(browser);
            using HttpResponseMessage creation = await SendAsync(browser, HttpMethod.Post, "/api/tasks/lists", token, new { name = "Projects" });
            TaskListSummaryDto list = (await creation.Content.ReadFromJsonAsync<TaskListSummaryDto>())!;
            await SendAsync(browser, HttpMethod.Post, "/api/tasks", token, new { title = "Project work", listId = list.Id });
            Guid ownerId = (await browser.GetFromJsonAsync<JsonElement>("/api/auth/session")).GetProperty("user").GetProperty("id").GetGuid();
            TaskItemSummaryDto[]? listed = await browser.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={list.Id}");
            using HttpResponseMessage unlist = await SendAsync(browser, HttpMethod.Patch, $"/api/tasks/{listed!.Single().Id}", token,
                new { listId = ownerId, expectedListId = list.Id });
            using HttpResponseMessage unlisted = await SendAsync(browser, HttpMethod.Post, "/api/tasks", token, new { title = "Personal errand" });

            using HttpResponseMessage secondList = await SendAsync(browser, HttpMethod.Post, "/api/tasks/lists", token, new { name = "Temporary" });
            TaskListSummaryDto temporary = (await secondList.Content.ReadFromJsonAsync<TaskListSummaryDto>())!;
            using HttpResponseMessage secondTask = await SendAsync(browser, HttpMethod.Post, "/api/tasks", token, new { title = "Keep after removal", listId = temporary.Id });
            using HttpResponseMessage delete = await SendAsync(browser, HttpMethod.Delete, $"/api/tasks/lists/{temporary.Id}?moveToListId={ownerId}", token);
            TaskItemSummaryDto[]? items = await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks");
            using (Assert.EnterMultipleScope())
            {
                Assert.That(unlist.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
                Assert.That(unlisted.StatusCode, Is.EqualTo(HttpStatusCode.Created));
                Assert.That(secondTask.StatusCode, Is.EqualTo(HttpStatusCode.Created));
                Assert.That(delete.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
                Assert.That(items, Has.Length.EqualTo(3));
                Assert.That(items!.Select(item => item.ListId), Is.All.EqualTo(ownerId));
            }
        }

        [Test]
        public async Task ManagesListsAndMovesArchivedTasksWhenDeletingAList()
        {
            await using TuskletFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            string initialToken = await GetRequestTokenAsync(browser);
            using HttpResponseMessage setup = await SendAsync(browser, HttpMethod.Post, "/api/auth/setup", initialToken,
                new { username = "lists-admin", password = "local-test-passphrase" });
            Assert.That(setup.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            string token = await GetRequestTokenAsync(browser);

            using HttpResponseMessage inboxTask = await SendAsync(browser, HttpMethod.Post, "/api/tasks", token, new { title = "Inbox task" });
            Guid inboxId = (await inboxTask.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("listId").GetGuid();
            string longestName = new('a', 40);
            string tooLong = longestName + "a";
            using HttpResponseMessage rejected = await SendAsync(browser, HttpMethod.Post, "/api/tasks/lists", token, new { name = tooLong });
            Assert.That(rejected.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            using HttpResponseMessage creation = await SendAsync(browser, HttpMethod.Post, "/api/tasks/lists", token, new { name = "  Projects  " });
            Assert.That(creation.StatusCode, Is.EqualTo(HttpStatusCode.Created));
            TaskListSummaryDto created = (await creation.Content.ReadFromJsonAsync<TaskListSummaryDto>())!;
            Assert.That(created.Name, Is.EqualTo("Projects"));
            Assert.That(created.TaskCount, Is.Zero);
            string listPath = $"/api/tasks/lists/{created.Id}";

            using HttpResponseMessage longRename = await SendAsync(browser, HttpMethod.Put, listPath, token, new { name = longestName });
            Assert.That(longRename.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage rejectedRename = await SendAsync(browser, HttpMethod.Put, listPath, token, new { name = tooLong });
            Assert.That(rejectedRename.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            using HttpResponseMessage renamed = await SendAsync(browser, HttpMethod.Put, listPath, token, new { name = "  Work  " });
            using HttpResponseMessage protectedInbox = await SendAsync(browser, HttpMethod.Delete, $"/api/tasks/lists/{inboxId}", token);
            using HttpResponseMessage createdTask = await SendAsync(browser, HttpMethod.Post, "/api/tasks", token,
                new { title = "Keep this task", listId = created.Id });
            Assert.That(createdTask.StatusCode, Is.EqualTo(HttpStatusCode.Created));
            TaskItemSummaryDto[]? active = await browser.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={created.Id}");
            TaskItemSummaryDto task = active!.Single();
            using HttpResponseMessage reordered = await SendAsync(browser, HttpMethod.Put, $"{listPath}/position", token,
                new { targetId = inboxId, before = true });
            TaskListSummaryDto[]? orderedLists = await browser.GetFromJsonAsync<TaskListSummaryDto[]>("/api/tasks/lists");
            TaskItemSummaryDto[]? orderedTasks = await browser.GetFromJsonAsync<TaskItemSummaryDto[]>("/api/tasks");
            string taskPath = $"/api/tasks/{task.Id}";
            using HttpResponseMessage move = await SendAsync(browser, HttpMethod.Patch, taskPath, token,
                new { listId = inboxId, expectedListId = created.Id });
            using HttpResponseMessage staleMove = await SendAsync(browser, HttpMethod.Patch, taskPath, token,
                new { listId = created.Id, expectedListId = created.Id });
            using HttpResponseMessage undo = await SendAsync(browser, HttpMethod.Patch, taskPath, token,
                new { listId = created.Id, expectedListId = inboxId });
            using (Assert.EnterMultipleScope())
            {
                Assert.That(reordered.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
                Assert.That(orderedLists!.Select(item => item.Id), Is.EqualTo(new[] { created.Id, inboxId }));
                Assert.That(orderedTasks!.Select(item => item.ListId), Is.EqualTo(new[] { created.Id, inboxId }));
                Assert.That(move.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
                Assert.That(staleMove.StatusCode, Is.EqualTo(HttpStatusCode.Conflict));
                Assert.That(undo.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            }
            using HttpResponseMessage archived = await SendAsync(browser, HttpMethod.Patch, $"/api/tasks/{task.Id}", token, new { isArchived = true });
            using HttpResponseMessage noDestination = await SendAsync(browser, HttpMethod.Delete, listPath, token);
            TaskListSummaryDto[]? before = await browser.GetFromJsonAsync<TaskListSummaryDto[]>("/api/tasks/lists");
            Assert.That(before!.Single(list => list.Id == created.Id).Name, Is.EqualTo("Work"));
            Assert.That(before!.Single(list => list.Id == created.Id).TaskCount, Is.EqualTo(1));

            using HttpResponseMessage deleted = await SendAsync(browser, HttpMethod.Delete, $"{listPath}?moveToListId={inboxId}", token);
            TaskListSummaryDto[]? after = await browser.GetFromJsonAsync<TaskListSummaryDto[]>("/api/tasks/lists");
            TaskItemSummaryDto[]? moved = await browser.GetFromJsonAsync<TaskItemSummaryDto[]>($"/api/tasks?listId={inboxId}&archived=true");
            using (Assert.EnterMultipleScope())
            {
                Assert.That(renamed.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
                Assert.That(protectedInbox.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
                Assert.That(archived.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
                Assert.That(noDestination.StatusCode, Is.EqualTo(HttpStatusCode.Conflict));
                Assert.That(deleted.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
                Assert.That(after!.Single().TaskCount, Is.EqualTo(2));
                Assert.That(moved!.Single().Id, Is.EqualTo(task.Id));
            }
        }
    }
}
