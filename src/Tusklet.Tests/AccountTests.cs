// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Net.Http.Headers;
using System.Security.Cryptography;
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

namespace Tusklet.Tests
{
    public partial class AccountTests
    {
        private const string Password = "local-test-passphrase";
        private const string Callback = "https://tusklet.test/api/auth/openid/callback";
        private const string SessionCookieName = "__Host-Tusklet.Session";

        [Test]
        public async Task SendsOneDailySummaryInTheProfileTimeZone()
        {
            await using TuskletFactory factory = new();
            using TestPushService transport = new(topic: "reminder-digest", lifetime: 10800);
            DateOnly day = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(1));
            TimeZoneInfo zone = TimeZoneInfo.FindSystemTimeZoneById("America/Los_Angeles");
            DateTime localMorning = day.ToDateTime(new TimeOnly(9, 0));
            FixedTimeProvider clock = new(TimeZoneInfo.ConvertTimeToUtc(localMorning, zone));
            await using WebApplicationFactory<Program> app = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.AddSingleton<TimeProvider>(clock);
                services.AddHttpClient("WebPushSender").ConfigurePrimaryHttpMessageHandler(() => transport);
            }));
            using HttpClient browser = factory.CreateBrowser(app);
            using HttpResponseMessage setup = await SendAsync(browser, await SessionAsync(browser), HttpMethod.Post,
                "/api/auth/setup", new { username = "admin", password = Password, timeZone = "America/Los_Angeles" });
            Assert.That(setup.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            JsonElement session = await SessionAsync(browser);
            using HttpResponseMessage preference = await SendAsync(browser, session, HttpMethod.Put, "/api/auth/preferences/dueTodayReminders",
                new { value = "on" });
            Assert.That(preference.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage create = await SendAsync(browser, session, HttpMethod.Post, "/api/tasks",
                new { title = "Today's task", dueDate = day });
            Assert.That(create.StatusCode, Is.EqualTo(HttpStatusCode.Created));

            using ECDiffieHellman key = ECDiffieHellman.Create(ECCurve.NamedCurves.nistP256);
            ECPoint point = key.ExportParameters(false).Q;
            using HttpResponseMessage subscribe = await SendAsync(browser, session, HttpMethod.Put, "/api/push", new
            {
                endpoint = "https://fcm.googleapis.com/reminder-digest",
                publicKey = WebEncoders.Base64UrlEncode([4, .. point.X!, .. point.Y!]),
                authSecret = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(16)),
            });
            Assert.That(subscribe.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));

            await using AsyncServiceScope scope = app.Services.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            using CancellationTokenSource timeout = new(TimeSpan.FromSeconds(15));
            IScheduler scheduler = await app.Services.GetRequiredService<ISchedulerFactory>().GetScheduler(timeout.Token);
            await transport.Responses.Writer.WriteAsync(HttpStatusCode.BadRequest, timeout.Token);
            await scheduler.TriggerJob(new JobKey(nameof(ReminderDigestJob)), timeout.Token);
            Assert.That(await transport.Requests.Reader.ReadAsync(timeout.Token), Is.True);
            await transport.Responses.Writer.WriteAsync(HttpStatusCode.Created, timeout.Token);
            await scheduler.TriggerJob(new JobKey(nameof(ReminderDigestJob)), timeout.Token);
            Assert.That(await transport.Requests.Reader.ReadAsync(timeout.Token), Is.True);
            while (!await db.ReminderDigests.AnyAsync(digest => digest.AcceptedAt != null, timeout.Token))
            {
                await Task.Delay(100, timeout.Token);
            }
            ReminderDigest sent = await db.ReminderDigests.SingleAsync(timeout.Token);
            Assert.That(sent.Date, Is.EqualTo(day));
            JobKey job = new(nameof(ReminderDigestJob));
            Assert.That(await scheduler.CheckExists(job, timeout.Token), Is.True);
            await scheduler.TriggerJob(job, timeout.Token);
            Assert.That(await db.ReminderDigests.CountAsync(timeout.Token), Is.EqualTo(1));
        }

        [Test]
        public async Task ChangesPasswordAndRetainsSignedOutSessionsInAccountHistory()
        {
            const string replacement = "replacement-test-passphrase";
            await using TuskletFactory factory = new();
            using HttpClient first = factory.CreateBrowser();
            using HttpClient second = factory.CreateBrowser();
            first.DefaultRequestHeaders.UserAgent.ParseAdd("Tusklet-Test/1.0");
            using HttpResponseMessage anonymous = await first.GetAsync("/api/auth/activity");
            Assert.That(anonymous.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            using HttpResponseMessage setup = await SendAsync(first, await SessionAsync(first), HttpMethod.Post,
                "/api/auth/setup", new { username = "admin", password = Password });
            Assert.That(setup.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));

            JsonElement session = await SessionAsync(first);
            using HttpResponseMessage invalid = await SendAsync(first, session, HttpMethod.Put,
                "/api/auth/password", new { currentPassword = "wrong", newPassword = replacement });
            Assert.That(invalid.StatusCode, Is.EqualTo(HttpStatusCode.UnprocessableEntity));
            using HttpResponseMessage change = await SendAsync(first, session, HttpMethod.Put,
                "/api/auth/password", new { currentPassword = Password, newPassword = replacement });
            Assert.That(change.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));

            JsonElement guest = await SessionAsync(second);
            using HttpResponseMessage oldLogin = await SendAsync(second, guest, HttpMethod.Post,
                "/api/auth/login", new { username = "admin", password = Password });
            Assert.That(oldLogin.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            using HttpResponseMessage login = await SendAsync(second, guest, HttpMethod.Post,
                "/api/auth/login", new { username = "admin", password = replacement });
            Assert.That(login.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            JsonElement active = (await first.GetFromJsonAsync<JsonElement>("/api/auth/activity")).GetProperty("active");
            Assert.That(active.GetArrayLength(), Is.EqualTo(2));
            Assert.That(active[0].GetProperty("isCurrent").GetBoolean(), Is.True);
            Assert.That(active[0].GetProperty("userAgent").GetString(), Is.EqualTo("Tusklet-Test/1.0"));

            using HttpResponseMessage logout = await SendAsync(second, await SessionAsync(second), HttpMethod.Post,
                "/api/auth/logout");
            Assert.That(logout.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            JsonElement activity = await first.GetFromJsonAsync<JsonElement>("/api/auth/activity");
            Assert.That(activity.GetProperty("active").GetArrayLength(), Is.EqualTo(1));
            Assert.That(activity.GetProperty("history").GetArrayLength(), Is.EqualTo(2));
        }

        [Test]
        public async Task OnlyOneRequestCanCreateAnAdministrator()
        {
            await using TuskletFactory factory = new();
            using HttpClient first = factory.CreateBrowser();
            using HttpClient second = factory.CreateBrowser();
            JsonElement firstSession = await SessionAsync(first);
            JsonElement secondSession = await SessionAsync(second);
            Assert.That(firstSession.GetProperty("setupRequired").GetBoolean(), Is.True);

            using HttpResponseMessage noCsrf = await first.PostAsJsonAsync("/api/auth/setup",
                new { username = "admin", password = Password });
            Assert.That(noCsrf.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));

            HttpResponseMessage[] responses = await Task.WhenAll(
                SendAsync(first, firstSession, HttpMethod.Post, "/api/auth/setup",
                    new { username = "first", password = Password }),
                SendAsync(second, secondSession, HttpMethod.Post, "/api/auth/setup",
                    new { username = "second", password = Password }));
            using HttpResponseMessage firstReply = responses[0];
            using HttpResponseMessage secondReply = responses[1];
            Assert.That(responses.Select(x => x.StatusCode),
                Is.EquivalentTo(new[] { HttpStatusCode.NoContent, HttpStatusCode.Unauthorized }));
            JsonElement afterSetup = await SessionAsync(first);
            Assert.That(afterSetup.GetProperty("setupRequired").GetBoolean(), Is.False);

            await using AsyncServiceScope scope = factory.Services.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            User user = await db.Users.SingleAsync();
            Assert.That(user.IsAdmin, Is.True);
            Assert.That(user.PasswordHash, Is.Not.EqualTo(Password));
        }

        [Test]
        public async Task AdminCanConfigureLinkAndSignInWithOpenId()
        {
            const string picture = "https://identity.test/avatars/original.png";
            const string updatedPicture = "https://identity.test/avatars/updated.png";
            using TestOpenIdProvider provider = new();
            await using TuskletFactory factory = new(provider);
            using HttpClient browser = factory.CreateBrowser();

            using HttpResponseMessage anonymousSettings = await browser.GetAsync("/api/admin/openid");
            Assert.That(anonymousSettings.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            JsonElement beforeSetup = await SessionAsync(browser);
            using HttpResponseMessage setup = await SendAsync(browser, beforeSetup, HttpMethod.Post,
                "/api/auth/setup", new { username = "admin", password = Password });
            Assert.That(setup.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            JsonElement admin = await SessionAsync(browser);
            Assert.That(admin.GetProperty("user").GetProperty("isAdmin").GetBoolean(), Is.True);

            using HttpResponseMessage save = await SendAsync(browser, admin, HttpMethod.Put, "/api/admin/openid",
                new { issuer = TestOpenIdProvider.Issuer, clientId = TestOpenIdProvider.ClientId,
                    clientSecret = TestOpenIdProvider.ClientSecret, callbackUrl = Callback, enabled = true });
            Assert.That(save.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage settings = await browser.GetAsync("/api/admin/openid");
            Assert.That(await settings.Content.ReadAsStringAsync(), Does.Not.Contain(TestOpenIdProvider.ClientSecret));
            await using (AsyncServiceScope scope = factory.Services.CreateAsyncScope())
            {
                TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
                OpenIdProvider saved = await db.OpenIdProviders.SingleAsync();
                Assert.That(saved.ProtectedClientSecret, Is.Not.EqualTo(TestOpenIdProvider.ClientSecret));
                Assert.That(await db.DataProtectionKeys.AnyAsync(), Is.True);
            }

            using HttpResponseMessage link = await StartOpenIdAsync(browser, await SessionAsync(browser), "link");
            using HttpResponseMessage linkResult = await browser.GetAsync(
                provider.Authorize(link.Headers.Location!, Callback, pictureUrl: picture));
            Assert.That(provider.CallbackFailure?.Message, Is.Null);
            Assert.That(linkResult.Headers.Location?.OriginalString, Is.EqualTo("/profile?openid=linked"));
            JsonElement linked = await SessionAsync(browser);
            Assert.That(linked.GetProperty("user").GetProperty("openIdLinked").GetBoolean(), Is.True);
            Assert.That(linked.GetProperty("user").GetProperty("pictureUrl").GetString(), Is.EqualTo(picture));
            using HttpResponseMessage logout = await SendAsync(browser, linked, HttpMethod.Post, "/api/auth/logout");
            Assert.That(logout.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));

            await using WebApplicationFactory<Program> replacement = factory.ReplaceContainer();
            using HttpClient replacementBrowser = factory.CreateBrowser(replacement);
            using HttpResponseMessage wrongLogin = await StartOpenIdAsync(
                replacementBrowser, await SessionAsync(replacementBrowser), "login");
            using HttpResponseMessage wrongResult = await replacementBrowser.GetAsync(
                provider.Authorize(wrongLogin.Headers.Location!, Callback, "unlinked-subject"));
            Assert.That(wrongResult.Headers.Location?.OriginalString, Is.EqualTo("/?openid=failed"));
            JsonElement signedOut = await SessionAsync(replacementBrowser);
            Assert.That(signedOut.GetProperty("user").ValueKind, Is.EqualTo(JsonValueKind.Null));

            const string destination = "/invite/example?source=tasks#join";
            using HttpResponseMessage login = await StartOpenIdAsync(replacementBrowser, signedOut, "login", destination);
            using HttpResponseMessage loginResult = await replacementBrowser.GetAsync(
                provider.Authorize(login.Headers.Location!, Callback, pictureUrl: updatedPicture));
            Assert.That(loginResult.Headers.Location?.OriginalString, Is.EqualTo(destination));
            Assert.That(SessionCookie(loginResult).Expires, Is.GreaterThan(DateTimeOffset.UtcNow));
            JsonElement signedIn = await SessionAsync(replacementBrowser);
            Assert.That(signedIn.GetProperty("user").GetProperty("username").GetString(), Is.EqualTo("admin"));
            Assert.That(signedIn.GetProperty("user").GetProperty("preferences").GetProperty("timeZone").GetString(), Is.EqualTo("Asia/Tokyo"));
            Assert.That(signedIn.GetProperty("user").GetProperty("pictureUrl").GetString(), Is.EqualTo(updatedPicture));
            using HttpResponseMessage secondLogout = await SendAsync(
                replacementBrowser, signedIn, HttpMethod.Post, "/api/auth/logout");
            Assert.That(secondLogout.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage passwordLogin = await SendAsync(replacementBrowser, await SessionAsync(replacementBrowser),
                HttpMethod.Post, "/api/auth/login", new { username = "ADMIN", password = Password });
            Assert.That(passwordLogin.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            SetCookieHeaderValue persistedSession = SessionCookie(passwordLogin);
            Assert.That(persistedSession.Expires, Is.GreaterThan(DateTimeOffset.UtcNow));
            JsonElement localSession = await SessionAsync(replacementBrowser);
            Assert.That(localSession.GetProperty("user").GetProperty("pictureUrl").GetString(), Is.EqualTo(updatedPicture));

            using HttpClient reopenedBrowser = factory.CreateBrowser();
            reopenedBrowser.DefaultRequestHeaders.Add("Cookie", $"{persistedSession.Name}={persistedSession.Value}");
            JsonElement reopenedSession = await SessionAsync(reopenedBrowser);
            Assert.That(reopenedSession.GetProperty("user").GetProperty("username").GetString(), Is.EqualTo("admin"));

            using HttpResponseMessage unlink = await SendAsync(
                replacementBrowser, localSession, HttpMethod.Delete, "/api/auth/openid/link");
            Assert.That(unlink.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            JsonElement unlinked = await SessionAsync(replacementBrowser);
            Assert.That(unlinked.GetProperty("user").GetProperty("openIdLinked").GetBoolean(), Is.False);
            Assert.That(unlinked.GetProperty("user").GetProperty("pictureUrl").ValueKind, Is.EqualTo(JsonValueKind.Null));
        }

        [Test]
        public async Task PreferencesAreMergedAcrossSessionsAndBelongToTheSignedInUser()
        {
            await using TuskletFactory factory = new();
            using HttpClient first = factory.CreateBrowser();
            using HttpClient second = factory.CreateBrowser();
            using HttpClient guest = factory.CreateBrowser();
            const string root = "/api/auth/preferences/";

            using HttpResponseMessage anonymous = await guest.PutAsJsonAsync(
                root + "language", new { value = "ru" });
            Assert.That(anonymous.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            using HttpResponseMessage setup = await SendAsync(first, await SessionAsync(first), HttpMethod.Post,
                "/api/auth/setup", new { username = "admin", password = Password });
            Assert.That(setup.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage login = await SendAsync(second, await SessionAsync(second), HttpMethod.Post,
                "/api/auth/login", new { username = "admin", password = Password });
            Assert.That(login.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));

            JsonElement firstSession = await SessionAsync(first);
            JsonElement secondSession = await SessionAsync(second);
            Assert.That(firstSession.GetProperty("user").GetProperty("preferences").EnumerateObject(), Is.Empty);
            using HttpResponseMessage missingToken = await first.PutAsJsonAsync(root + "language", new { value = "ru" });
            Assert.That(missingToken.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            using HttpResponseMessage invalid = await SendAsync(first, firstSession, HttpMethod.Put,
                root + "language", new { value = "missing" });
            Assert.That(invalid.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            using HttpResponseMessage invalidShortcut = await SendAsync(first, firstSession, HttpMethod.Put,
                root + "taskDueDateShortcut", new { value = "2026-11-27" });
            Assert.That(invalidShortcut.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            using HttpResponseMessage invalidColor = await SendAsync(first, firstSession, HttpMethod.Put,
                root + "lastTaskListColor", new { value = "#12345g" });
            Assert.That(invalidColor.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            using HttpResponseMessage invalidList = await SendAsync(first, firstSession, HttpMethod.Put,
                root + "taskListId", new { value = "all" });
            Assert.That(invalidList.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));

            HttpResponseMessage[] writes = await Task.WhenAll(
                SendAsync(first, firstSession, HttpMethod.Put, root + "taskGrouping", new { value = "list" }),
                SendAsync(second, secondSession, HttpMethod.Put, root + "taskSorting", new { value = "dueDate" }),
                SendAsync(first, firstSession, HttpMethod.Put, root + "language", new { value = "ru" }),
                SendAsync(second, secondSession, HttpMethod.Put, root + "taskDueDateShortcut", new { value = "halfYear" }),
                SendAsync(first, firstSession, HttpMethod.Put, root + "lastTaskListColor", new { value = "#123456" }));
            using HttpResponseMessage grouping = writes[0];
            using HttpResponseMessage sorting = writes[1];
            using HttpResponseMessage language = writes[2];
            using HttpResponseMessage shortcut = writes[3];
            using HttpResponseMessage color = writes[4];
            Assert.That(writes.Select(reply => reply.StatusCode), Is.All.EqualTo(HttpStatusCode.NoContent));

            string taskListId = Guid.NewGuid().ToString();
            using HttpResponseMessage list = await SendAsync(first, firstSession, HttpMethod.Put,
                root + "taskListId", new { value = taskListId });
            Assert.That(list.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));

            JsonElement values = (await SessionAsync(second)).GetProperty("user").GetProperty("preferences");
            Assert.Multiple(() =>
            {
                Assert.That(values.GetProperty("taskGrouping").GetString(), Is.EqualTo("list"));
                Assert.That(values.GetProperty("taskSorting").GetString(), Is.EqualTo("dueDate"));
                Assert.That(values.GetProperty("language").GetString(), Is.EqualTo("ru"));
                Assert.That(values.GetProperty("taskDueDateShortcut").GetString(), Is.EqualTo("halfYear"));
                Assert.That(values.GetProperty("lastTaskListColor").GetString(), Is.EqualTo("#123456"));
                Assert.That(values.GetProperty("taskListId").GetString(), Is.EqualTo(taskListId));
            });
            using HttpResponseMessage reset = await SendAsync(second, secondSession, HttpMethod.Put,
                root + "language", new { value = "auto" });
            Assert.That(reset.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage resetShortcut = await SendAsync(second, secondSession, HttpMethod.Put,
                root + "taskDueDateShortcut", new { value = "none" });
            Assert.That(resetShortcut.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage resetList = await SendAsync(second, secondSession, HttpMethod.Put,
                root + "taskListId", new { value = string.Empty });
            Assert.That(resetList.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            JsonElement refreshed = (await SessionAsync(first)).GetProperty("user").GetProperty("preferences");
            Assert.That(refreshed.GetProperty("language").GetString(), Is.EqualTo("auto"));
            Assert.That(refreshed.GetProperty("taskDueDateShortcut").GetString(), Is.EqualTo("none"));
            Assert.That(refreshed.GetProperty("taskListId").GetString(), Is.Empty);
            Assert.That((await SessionAsync(guest)).GetProperty("user").ValueKind, Is.EqualTo(JsonValueKind.Null));
        }

        [Test]
        public async Task SignInPushReachesEachSubscribedBrowserAndRetriesTransientFailures()
        {
            await using TuskletFactory factory = new();
            using TestPushService transport = new();
            await using WebApplicationFactory<Program> app = factory.WithWebHostBuilder(builder =>
                builder.ConfigureTestServices(services => services.AddHttpClient("WebPushSender")
                    .ConfigurePrimaryHttpMessageHandler(() => transport)));
            using HttpClient device = factory.CreateBrowser(app);
            using HttpClient visitor = factory.CreateBrowser(app);
            using HttpResponseMessage setup = await SendAsync(device, await SessionAsync(device), HttpMethod.Post,
                "/api/auth/setup", new { username = "admin", password = Password, timeZone = "Europe/Paris" });
            JsonElement owner = await SessionAsync(device);
            Assert.That(owner.GetProperty("user").GetProperty("preferences").GetProperty("timeZone").GetString(), Is.EqualTo("Europe/Paris"));
            using HttpResponseMessage manual = await SendAsync(device, owner, HttpMethod.Put, "/api/auth/preferences/timeZone",
                new { value = "America/Los_Angeles" });
            Assert.That(manual.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            JsonElement key = await device.GetFromJsonAsync<JsonElement>("/api/push");
            Assert.That(key.GetProperty("publicKey").GetString(), Has.Length.EqualTo(87));
            using ECDiffieHellman ecdh = ECDiffieHellman.Create(ECCurve.NamedCurves.nistP256);
            ECPoint point = ecdh.ExportParameters(false).Q;
            string publicKey = WebEncoders.Base64UrlEncode([4, .. point.X!, .. point.Y!]);
            string authSecret = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(16));
            const string endpoint = "https://fcm.googleapis.com/test-device";
            using HttpResponseMessage invalid = await SendAsync(device, owner, HttpMethod.Put, "/api/push",
                new { endpoint = "https://localhost/private", publicKey, authSecret });
            Assert.That(invalid.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            using HttpResponseMessage subscribe = await SendAsync(device, owner, HttpMethod.Put, "/api/push",
                new { endpoint, publicKey, authSecret });
            Assert.That(subscribe.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            JsonElement state = await device.GetFromJsonAsync<JsonElement>("/api/push");
            Assert.That(state.GetProperty("endpoint").GetString(), Is.EqualTo(endpoint));
            using HttpResponseMessage failed = await SendAsync(visitor, await SessionAsync(visitor), HttpMethod.Post,
                "/api/auth/login", new { username = "admin", password = "incorrect" });
            Assert.That(failed.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            Assert.That(transport.Requests.Reader.TryPeek(out _), Is.False);

            using CancellationTokenSource timeout = new(TimeSpan.FromSeconds(12));
            using HttpResponseMessage login = await SendAsync(visitor, await SessionAsync(visitor), HttpMethod.Post,
                "/api/auth/login", new { username = "admin", password = Password, timeZone = "Asia/Tokyo" });
            Assert.That(login.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            Assert.That(await transport.Requests.Reader.ReadAsync(timeout.Token), Is.True);
            await transport.Responses.Writer.WriteAsync(HttpStatusCode.ServiceUnavailable);
            Assert.That(await transport.Requests.Reader.ReadAsync(timeout.Token), Is.True);
            await transport.Responses.Writer.WriteAsync(HttpStatusCode.Created);
            JsonElement saved = await SessionAsync(visitor);
            Assert.That(saved.GetProperty("user").GetProperty("preferences").GetProperty("timeZone").GetString(),
                Is.EqualTo("America/Los_Angeles"));
            using HttpResponseMessage secondSubscription = await SendAsync(visitor, saved, HttpMethod.Put, "/api/push",
                new { endpoint = "https://fcm.googleapis.com/other-device", publicKey, authSecret });
            Assert.That(secondSubscription.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage logout = await SendAsync(device, owner, HttpMethod.Post, "/api/auth/logout");
            Assert.That(logout.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            Assert.That((await SessionAsync(device)).GetProperty("user").ValueKind, Is.EqualTo(JsonValueKind.Null));

            using HttpClient next = factory.CreateBrowser(app);
            using HttpResponseMessage anotherLogin = await SendAsync(next, await SessionAsync(next), HttpMethod.Post,
                "/api/auth/login", new { username = "admin", password = Password });
            Assert.That(anotherLogin.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            Assert.That(await transport.Requests.Reader.ReadAsync(timeout.Token), Is.True);
            await transport.Responses.Writer.WriteAsync(HttpStatusCode.Created);
            Assert.That(await transport.Requests.Reader.ReadAsync(timeout.Token), Is.True);
            await transport.Responses.Writer.WriteAsync(HttpStatusCode.Created);

            await using AsyncServiceScope scope = app.Services.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            Assert.That(await db.PushSubscriptions.CountAsync(), Is.EqualTo(2));
            Assert.That(await db.PushSigningKeys.CountAsync(), Is.EqualTo(1));
        }

        private static SetCookieHeaderValue SessionCookie(HttpResponseMessage response)
        {
            return response.Headers.GetValues("Set-Cookie").Select(value => SetCookieHeaderValue.Parse(value))
                .Single(cookie => cookie.Name == SessionCookieName);
        }

        private static Task<JsonElement> SessionAsync(HttpClient browser)
        {
            return browser.GetFromJsonAsync<JsonElement>("/api/auth/session");
        }

        private static async Task<HttpResponseMessage> SendAsync(HttpClient browser, JsonElement session, HttpMethod method,
            string path, object? body = null)
        {
            using HttpRequestMessage request = new(method, path);
            request.Headers.Add("X-CSRF-Token", session.GetProperty("requestToken").GetString());
            if (body is not null)
            {
                request.Content = JsonContent.Create(body);
            }
            return await browser.SendAsync(request);
        }

        private static async Task<HttpResponseMessage> StartOpenIdAsync(HttpClient browser, JsonElement session, string action, string returnUrl = "/")
        {
            using FormUrlEncodedContent form = new(new Dictionary<string, string>
            {
                ["__RequestVerificationToken"] = session.GetProperty("requestToken").GetString()!,
                ["timeZone"] = "Asia/Tokyo",
                ["returnUrl"] = returnUrl,
            });
            return await browser.PostAsync($"/api/auth/openid/{action}", form);
        }
    }
}
