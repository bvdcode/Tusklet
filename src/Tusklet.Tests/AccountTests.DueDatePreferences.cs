// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using NUnit.Framework;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Tusklet.Tests
{
    public partial class AccountTests
    {
        [Test]
        public async Task DueDatePreferencesAreIndependentPerListAcrossSessions()
        {
            await using TuskletFactory factory = new();
            using HttpClient first = factory.CreateBrowser();
            using HttpClient second = factory.CreateBrowser();
            using HttpResponseMessage setup = await SendAsync(first, await SessionAsync(first),
                HttpMethod.Post, "/api/auth/setup", new { username = "admin", password = Password });
            using HttpResponseMessage login = await SendAsync(second, await SessionAsync(second),
                HttpMethod.Post, "/api/auth/login", new { username = "admin", password = Password });
            Assert.That(setup.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            Assert.That(login.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            JsonElement firstSession = await SessionAsync(first);
            JsonElement secondSession = await SessionAsync(second);
            using HttpResponseMessage work = await SendAsync(first, firstSession, HttpMethod.Post, "/api/tasks/lists", new { name = "Work" });
            using HttpResponseMessage shopping = await SendAsync(first, firstSession, HttpMethod.Post, "/api/tasks/lists", new { name = "Shopping" });
            string workKey = $"taskDueDate.{(await work.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid():D}";
            string shoppingKey = $"taskDueDate.{(await shopping.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid():D}";
            const string root = "/api/auth/preferences/";
            using HttpResponseMessage invalid = await SendAsync(first, firstSession, HttpMethod.Put, root + workKey, new { value = "2027-02-30" });
            using HttpResponseMessage missing = await SendAsync(first, firstSession, HttpMethod.Put, root + $"taskDueDate.{Guid.NewGuid():D}", new { value = "week" });
            Assert.That(invalid.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            Assert.That(missing.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));

            HttpResponseMessage[] writes = await Task.WhenAll(
                SendAsync(first, firstSession, HttpMethod.Put, root + workKey, new { value = "week" }),
                SendAsync(second, secondSession, HttpMethod.Put, root + shoppingKey, new { value = "2027-02-28" }));
            using HttpResponseMessage workSaved = writes[0];
            using HttpResponseMessage shoppingSaved = writes[1];
            Assert.That(writes.Select(reply => reply.StatusCode), Is.All.EqualTo(HttpStatusCode.NoContent));
            JsonElement preferences = (await SessionAsync(second)).GetProperty("user").GetProperty("preferences");
            Assert.That(preferences.GetProperty(workKey).GetString(), Is.EqualTo("week"));
            Assert.That(preferences.GetProperty(shoppingKey).GetString(), Is.EqualTo("2027-02-28"));

            using HttpResponseMessage clear = await SendAsync(second, secondSession, HttpMethod.Put, root + workKey, new { value = "none" });
            Assert.That(clear.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            preferences = (await SessionAsync(first)).GetProperty("user").GetProperty("preferences");
            Assert.That(preferences.GetProperty(workKey).GetString(), Is.EqualTo("none"));
            Assert.That(preferences.GetProperty(shoppingKey).GetString(), Is.EqualTo("2027-02-28"));
        }
    }
}
