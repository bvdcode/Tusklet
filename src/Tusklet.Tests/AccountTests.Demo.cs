// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using NUnit.Framework;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Tusklet.Server;
using Tusklet.Server.Database;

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
            Assert.That((await second.GetFromJsonAsync<JsonElement>("/api/tasks")).GetArrayLength(), Is.Zero);

            using HttpResponseMessage logout = await SendAsync(first, firstSession, HttpMethod.Post, "/api/auth/logout");
            Assert.That(logout.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage login = await SendAsync(first, await SessionAsync(first), HttpMethod.Post, "/api/auth/login",
                new { username = "GUEST", password = "a" });
            Assert.That(login.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            Assert.That((await first.GetFromJsonAsync<JsonElement>("/api/tasks")).GetArrayLength(), Is.EqualTo(1));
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
            User guest = await scope.ServiceProvider.GetRequiredService<TuskletDbContext>().Users.SingleAsync();
            Assert.That(guest.IsAdmin, Is.False);
        }

        [Test]
        public async Task PrivateInstanceRejectsUnknownUsersAndCannotBeStartedInDemoModeWithItsDatabase()
        {
            await using TuskletFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            JsonElement anonymous = await SessionAsync(browser);

            using HttpResponseMessage login = await SendAsync(browser, anonymous, HttpMethod.Post, "/api/auth/login",
                new { username = "guest", password = "a" });
            Assert.That(login.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            Assert.That((await SessionAsync(browser)).GetProperty("setupRequired").GetBoolean(), Is.True);

            using HttpResponseMessage setup = await SendAsync(browser, anonymous, HttpMethod.Post, "/api/auth/setup",
                new { username = "admin", password = Password });
            Assert.That(setup.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));

            await using WebApplicationFactory<Program> app = EnableDemoMode(factory);
            Assert.That(() => factory.CreateBrowser(app), Throws.InvalidOperationException
                .With.Message.Contains("Demo mode requires a separate PostgreSQL database"));
        }

        private static WebApplicationFactory<Program> EnableDemoMode(TuskletFactory factory)
        {
            return factory.WithWebHostBuilder(builder => builder.UseSetting("TUSKLET_DEMO_MODE", "true"));
        }
    }
}
