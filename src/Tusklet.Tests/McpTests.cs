// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Mvc.Testing.Handlers;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using NUnit.Framework;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Net.ServerSentEvents;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Tusklet.Server.Database;

namespace Tusklet.Tests
{
    public class McpTests
    {
        private const string Endpoint = "/api/mcp";
        private const string Resource = "https://tusklet.test" + Endpoint;
        private const string Callback = "https://client.test/callback";
        private const string Verifier = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        private const string ProxyPath = "/api/admin/trusted-proxy";

        [TestCase(null, "tasks")]
        [TestCase("offline_access tasks", "tasks offline_access")]
        public async Task ConnectsMcpThroughOAuthAndRevokesItsAccountSession(string? requestedScope, string grantedScope)
        {
            await using TuskletFactory factory = new();
            using HttpClient browser = factory.CreateBrowser();
            using HttpClient client = factory.CreateBrowser();
            string csrf = await SetUpAsync(browser);

            client.DefaultRequestHeaders.Add("Origin", "https://different.test");
            using HttpResponseMessage foreignOrigin = await RpcAsync(client, null, "tools/list");
            client.DefaultRequestHeaders.Remove("Origin");
            Assert.That(foreignOrigin.StatusCode, Is.EqualTo(HttpStatusCode.Forbidden));
            using HttpResponseMessage stream = await client.GetAsync(Endpoint);
            Assert.That(stream.StatusCode, Is.EqualTo(HttpStatusCode.MethodNotAllowed));
            using HttpResponseMessage denied = await RpcAsync(browser, null, "tools/list");
            Assert.That(denied.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            Assert.That(denied.Headers.WwwAuthenticate.ToString(), Does.Contain("/.well-known/oauth-protected-resource/api/mcp"));
            JsonElement metadata = await client.GetFromJsonAsync<JsonElement>("/.well-known/oauth-protected-resource/api/mcp");
            Assert.That(metadata.GetProperty("resource").GetString(), Is.EqualTo(Resource));
            JsonElement authorization = await client.GetFromJsonAsync<JsonElement>("/.well-known/oauth-authorization-server");
            Assert.That(authorization.GetProperty("scopes_supported").EnumerateArray().Select(value => value.GetString()),
                Is.EquivalentTo(new[] { "tasks", "offline_access" }));

            using HttpResponseMessage register = await client.PostAsJsonAsync("/oauth/register", new
            {
                client_name = "Test client",
                redirect_uris = new[] { Callback },
            });
            Assert.That(register.StatusCode, Is.EqualTo(HttpStatusCode.Created));
            JsonElement registration = await ReadAsync(register);
            Assert.That(registration.GetProperty("client_name").GetString(), Is.EqualTo("Test client"));
            Assert.That(registration.GetProperty("scope").GetString(), Is.EqualTo("tasks offline_access"));
            string clientId = registration.GetProperty("client_id").GetString()!;
            string consentRequest = await AuthorizeAsync(client, clientId, requestedScope);
            using HttpResponseMessage disabled = await ChangeAsync(browser, HttpMethod.Post, "/api/mcp/consent", csrf,
                new { request = consentRequest, approved = true });
            Assert.That(disabled.StatusCode, Is.EqualTo(HttpStatusCode.Forbidden));

            using HttpResponseMessage enable = await ChangeAsync(browser, HttpMethod.Put, "/api/auth/mcp", csrf, new { enabled = true });
            Assert.That(enable.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage csrfFailure = await browser.PostAsJsonAsync("/api/mcp/consent", new { request = consentRequest, approved = true });
            Assert.That(csrfFailure.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            using HttpResponseMessage approved = await ChangeAsync(browser, HttpMethod.Post, "/api/mcp/consent", csrf,
                new { request = consentRequest, approved = true });
            approved.EnsureSuccessStatusCode();
            Uri redirect = new((await ReadAsync(approved)).GetProperty("redirectUrl").GetString()!);
            Assert.That(redirect.GetLeftPart(UriPartial.Path), Is.EqualTo(Callback));
            Assert.That(QueryHelpers.ParseQuery(redirect.Query)["state"].ToString(), Is.EqualTo("client-state"));
            string code = QueryHelpers.ParseQuery(redirect.Query)["code"].ToString();

            using HttpResponseMessage badVerifier = await ExchangeAsync(client, clientId, code, new string('x', 43));
            Assert.That(badVerifier.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            using HttpResponseMessage exchange = await ExchangeAsync(client, clientId, code, Verifier);
            exchange.EnsureSuccessStatusCode();
            JsonElement tokens = await ReadAsync(exchange);
            Assert.That(tokens.GetProperty("scope").GetString(), Is.EqualTo(grantedScope));
            string access = tokens.GetProperty("access_token").GetString()!;
            string refresh = tokens.GetProperty("refresh_token").GetString()!;
            using HttpResponseMessage replay = await ExchangeAsync(client, clientId, code, Verifier);
            Assert.That(replay.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));

            await VerifyTaskToolsAsync(client, browser, access);
            using HttpResponseMessage expanded = await RefreshAsync(client, clientId, refresh,
                requestedScope is null ? "tasks offline_access" : "tasks offline_access admin");
            Assert.That(expanded.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            JsonElement renewed = await VerifyRenewalAsync(factory, client, clientId, refresh);
            Assert.That(renewed.GetProperty("scope").GetString(), Is.EqualTo(grantedScope));
            using HttpResponseMessage refreshReplay = await RefreshAsync(client, clientId, refresh);
            Assert.That(refreshReplay.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));

            JsonElement activity = await browser.GetFromJsonAsync<JsonElement>("/api/auth/activity");
            JsonElement connection = activity.GetProperty("active").EnumerateArray()
                .Single(session => session.GetProperty("method").GetInt32() == 2);
            Assert.That(connection.GetProperty("mcpClientName").GetString(), Is.EqualTo("Test client"));
            using HttpResponseMessage revoke = await ChangeAsync(browser, HttpMethod.Delete,
                $"/api/auth/mcp/sessions/{connection.GetProperty("id").GetGuid()}", csrf);
            Assert.That(revoke.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            using HttpResponseMessage revoked = await RpcAsync(client, renewed.GetProperty("access_token").GetString(), "tools/list");
            Assert.That(revoked.StatusCode, Is.EqualTo(HttpStatusCode.Unauthorized));
            using HttpResponseMessage revokedRefresh = await RefreshAsync(client, clientId, renewed.GetProperty("refresh_token").GetString()!);
            Assert.That(revokedRefresh.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
        }

        [Test]
        public async Task OnlyForwardsAddressAndSchemeFromTheTrustedProxy()
        {
            await using TuskletFactory factory = new();
            IPAddress proxy = IPAddress.Parse("172.21.0.8");
            using HttpClient browser = new(new CookieContainerHandler
            {
                InnerHandler = factory.Server.CreateHandler(context => context.Connection.RemoteIpAddress = proxy),
            }) { BaseAddress = new Uri("https://tusklet.test") };
            string csrf = await SetUpAsync(browser);
            using HttpResponseMessage invalid = await ChangeAsync(browser, HttpMethod.Put, ProxyPath, csrf, new { network = "0.0.0.0/0" });
            using HttpResponseMessage mismatch = await ChangeAsync(browser, HttpMethod.Put, ProxyPath, csrf, new { network = "172.21.0.32" });
            Assert.That(invalid.StatusCode, Is.EqualTo(HttpStatusCode.BadRequest));
            Assert.That(mismatch.StatusCode, Is.EqualTo(HttpStatusCode.Conflict));

            using HttpResponseMessage saved = await ChangeAsync(browser, HttpMethod.Put, ProxyPath, csrf, new { network = "172.21.0.0/28" });
            Assert.That(saved.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            JsonElement setting = await browser.GetFromJsonAsync<JsonElement>(ProxyPath);
            Assert.That(setting.GetProperty("network").GetString(), Is.EqualTo("172.21.0.0/28"));
            Assert.That(setting.GetProperty("connectingAddress").GetString(), Is.EqualTo(proxy.ToString()));

            using HttpClient trusted = new(factory.Server.CreateHandler(context => context.Connection.RemoteIpAddress = proxy));
            using HttpClient untrusted = new(factory.Server.CreateHandler(context => context.Connection.RemoteIpAddress = IPAddress.Parse("172.21.0.32")));
            foreach (HttpClient client in new[] { trusted, untrusted })
            {
                client.DefaultRequestHeaders.Add("X-Forwarded-For", "203.0.113.23");
                client.DefaultRequestHeaders.Add("X-Forwarded-Proto", "https");
            }
            const string metadata = "http://tusklet.test/.well-known/oauth-protected-resource/api/mcp";
            JsonElement forwarded = await trusted.GetFromJsonAsync<JsonElement>(metadata);
            JsonElement ignored = await untrusted.GetFromJsonAsync<JsonElement>(metadata);
            Assert.That(forwarded.GetProperty("resource").GetString(), Is.EqualTo(Resource));
            Assert.That(ignored.GetProperty("resource").GetString(), Is.EqualTo("http://tusklet.test/api/mcp"));

            browser.DefaultRequestHeaders.Add("X-Forwarded-For", "203.0.113.23");
            using HttpResponseMessage signIn = await ChangeAsync(browser, HttpMethod.Post, "/api/auth/login", csrf,
                new { username = "mcp-admin", password = "local-test-passphrase" });
            signIn.EnsureSuccessStatusCode();
            JsonElement activity = await browser.GetFromJsonAsync<JsonElement>("/api/auth/activity");
            JsonElement current = activity.GetProperty("active").EnumerateArray().Single(session => session.GetProperty("isCurrent").GetBoolean());
            Assert.That(current.GetProperty("ipAddress").GetString(), Is.EqualTo("203.0.113.23"));
            csrf = await RequestTokenAsync(browser);
            using HttpResponseMessage clear = await ChangeAsync(browser, HttpMethod.Put, ProxyPath, csrf, new { network = "" });
            Assert.That(clear.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
            JsonElement cleared = await trusted.GetFromJsonAsync<JsonElement>(metadata);
            Assert.That(cleared.GetProperty("resource").GetString(), Is.EqualTo("http://tusklet.test/api/mcp"));
        }

        private static async Task VerifyTaskToolsAsync(HttpClient client, HttpClient browser, string access)
        {
            using HttpResponseMessage initialize = await RpcAsync(client, access, "initialize", new
            {
                protocolVersion = "2025-11-25",
                capabilities = new { },
                clientInfo = new { name = "Test", version = "1" },
            });
            initialize.EnsureSuccessStatusCode();
            using HttpResponseMessage tools = await RpcAsync(client, access, "tools/list");
            tools.EnsureSuccessStatusCode();
            JsonElement[] descriptors = (await ReadRpcAsync(tools)).GetProperty("result").GetProperty("tools").EnumerateArray().ToArray();
            Assert.That(descriptors.Select(tool => tool.GetProperty("name").GetString()), Does.Contain("find_tasks"));
            foreach (JsonElement tool in descriptors)
            {
                JsonElement scheme = tool.GetProperty("_meta").GetProperty("securitySchemes").EnumerateArray().Single();
                Assert.That(scheme.GetProperty("type").GetString(), Is.EqualTo("oauth2"));
                Assert.That(scheme.GetProperty("scopes").EnumerateArray().Single().GetString(), Is.EqualTo("tasks"));
            }
            string csrf = await RequestTokenAsync(browser);
            using HttpResponseMessage list = await ChangeAsync(browser, HttpMethod.Post, "/api/tasks/lists", csrf, new { name = "Main" });
            JsonElement createdList = await ReadAsync(list);
            Guid listId = createdList.GetProperty("id").GetGuid();
            using HttpResponseMessage preference = await ChangeAsync(browser, HttpMethod.Put, "/api/auth/preferences/defaultTaskListId",
                csrf, new { value = listId.ToString() });
            preference.EnsureSuccessStatusCode();
            using HttpResponseMessage created = await RpcAsync(client, access, "tools/call",
                new { name = "create_task", arguments = new { title = "Created through MCP" } });
            created.EnsureSuccessStatusCode();
            JsonElement result = (await ReadRpcAsync(created)).GetProperty("result").GetProperty("structuredContent");
            using HttpResponseMessage step = await ChangeAsync(browser, HttpMethod.Post,
                $"/api/tasks/{result.GetProperty("id").GetGuid()}/steps", csrf, new { title = "Step" });
            step.EnsureSuccessStatusCode();
            JsonElement createdStep = await ReadAsync(step);
            using HttpResponseMessage find = await RpcAsync(client, access, "tools/call",
                new { name = "find_tasks", arguments = new { search = "through MCP" } });
            find.EnsureSuccessStatusCode();
            JsonElement found = await ReadToolItemAsync(find);
            Assert.That(found.GetProperty("title").GetString(), Is.EqualTo("Created through MCP"));
            using HttpResponseMessage lists = await RpcAsync(client, access, "tools/call", new { name = "list_task_lists" });
            lists.EnsureSuccessStatusCode();
            JsonElement foundList = await ReadToolItemAsync(lists);
            JsonElement tasks = await browser.GetFromJsonAsync<JsonElement>("/api/tasks");
            JsonElement task = tasks.EnumerateArray().Single();
            Assert.That(task.GetProperty("title").GetString(), Is.EqualTo("Created through MCP"));
            Guid id = task.GetProperty("id").GetGuid();
            JsonElement foundStep = found.GetProperty("steps").EnumerateArray().Single();
            using (Assert.EnterMultipleScope())
            {
                Assert.That(task.GetProperty("listId").GetGuid(), Is.EqualTo(listId));
                Assert.That(result.GetProperty("id").GetGuid(), Is.EqualTo(id));
                Assert.That(result.GetProperty("listId").GetGuid(), Is.EqualTo(listId));
                Assert.That(result.GetProperty("listName").GetString(), Is.EqualTo("Main"));
                Assert.That(result.GetProperty("url").GetString(), Is.EqualTo($"https://tusklet.test/tasks/{id}"));
                foreach (JsonElement item in new[] { result, found, foundStep, foundList, createdList, createdStep })
                {
                    AssertRecentUtc(item.GetProperty("createdAt"));
                    AssertRecentUtc(item.GetProperty("updatedAt"));
                }
            }
        }

        private static async Task<JsonElement> ReadToolItemAsync(HttpResponseMessage response)
        {
            JsonElement content = (await ReadRpcAsync(response)).GetProperty("result").GetProperty("content");
            string text = content.EnumerateArray().Single().GetProperty("text").GetString()!;
            return JsonSerializer.Deserialize<JsonElement>(text).EnumerateArray().Single();
        }

        private static void AssertRecentUtc(JsonElement value)
        {
            DateTime timestamp = value.GetDateTime();
            Assert.That(timestamp.Kind, Is.EqualTo(DateTimeKind.Utc));
            Assert.That(timestamp, Is.EqualTo(DateTime.UtcNow).Within(TimeSpan.FromMinutes(1)));
        }

        private static async Task<JsonElement> VerifyRenewalAsync(TuskletFactory factory, HttpClient client, string clientId, string refresh)
        {
            await using AsyncServiceScope scope = factory.Services.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            AccountSession session = await db.AccountSessions.SingleAsync(item => item.Method == SignInMethod.Mcp);
            Assert.That(session.ExpiresAt, Is.EqualTo(DateTime.UtcNow.AddDays(90)).Within(TimeSpan.FromMinutes(1)));

            session.ExpiresAt = DateTime.UtcNow.AddMinutes(5);
            await db.SaveChangesAsync();
            using HttpResponseMessage rotated = await RefreshAsync(client, clientId, refresh);
            rotated.EnsureSuccessStatusCode();
            JsonElement tokens = await ReadAsync(rotated);
            await db.Entry(session).ReloadAsync();
            Assert.That(session.ExpiresAt, Is.EqualTo(DateTime.UtcNow.AddDays(90)).Within(TimeSpan.FromMinutes(1)));
            Assert.That(tokens.GetProperty("expires_in").GetInt32(), Is.EqualTo(3600));
            using HttpResponseMessage tools = await RpcAsync(client, tokens.GetProperty("access_token").GetString(), "tools/list");
            tools.EnsureSuccessStatusCode();
            return tokens;
        }

        private static async Task<string> AuthorizeAsync(HttpClient client, string clientId, string? scope)
        {
            string location = QueryHelpers.AddQueryString("/oauth/authorize", new Dictionary<string, string?>
            {
                ["client_id"] = clientId,
                ["redirect_uri"] = Callback,
                ["response_type"] = "code",
                ["code_challenge_method"] = "S256",
                ["code_challenge"] = WebEncoders.Base64UrlEncode(SHA256.HashData(Encoding.ASCII.GetBytes(Verifier))),
                ["resource"] = Resource,
                ["scope"] = scope,
                ["state"] = "client-state",
            });
            using HttpResponseMessage response = await client.GetAsync(location);
            Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.Redirect));
            Uri redirect = new(client.BaseAddress!, response.Headers.Location!);
            Assert.That(redirect.AbsolutePath, Is.EqualTo("/mcp/authorize"));
            return QueryHelpers.ParseQuery(redirect.Query)["request"].ToString();
        }

        private static Task<HttpResponseMessage> ExchangeAsync(HttpClient client, string clientId, string code, string verifier) =>
            PostTokenAsync(client, new Dictionary<string, string>
            {
                ["grant_type"] = "authorization_code",
                ["client_id"] = clientId,
                ["code"] = code,
                ["code_verifier"] = verifier,
                ["redirect_uri"] = Callback,
                ["resource"] = Resource,
            });

        private static Task<HttpResponseMessage> RefreshAsync(HttpClient client, string clientId, string token, string? scope = null)
        {
            Dictionary<string, string> fields = new()
            {
                ["grant_type"] = "refresh_token",
                ["client_id"] = clientId,
                ["refresh_token"] = token,
            };
            if (scope is not null)
            {
                fields.Add("scope", scope);
            }
            return PostTokenAsync(client, fields);
        }

        private static async Task<HttpResponseMessage> PostTokenAsync(HttpClient client, Dictionary<string, string> fields)
        {
            using FormUrlEncodedContent content = new(fields);
            return await client.PostAsync("/oauth/token", content);
        }

        private static async Task<HttpResponseMessage> RpcAsync(HttpClient client, string? access, string method, object? parameters = null)
        {
            using HttpRequestMessage request = new(HttpMethod.Post, Endpoint)
            {
                Content = JsonContent.Create(new { jsonrpc = "2.0", id = 1, method, @params = parameters ?? new { } }),
            };
            request.Headers.Accept.ParseAdd("application/json, text/event-stream");
            request.Headers.Add("MCP-Protocol-Version", "2025-11-25");
            if (access is not null)
            {
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", access);
            }
            return await client.SendAsync(request);
        }

        private static async Task<string> SetUpAsync(HttpClient browser)
        {
            using HttpResponseMessage setup = await ChangeAsync(browser, HttpMethod.Post, "/api/auth/setup",
                await RequestTokenAsync(browser), new { username = "mcp-admin", password = "local-test-passphrase" });
            setup.EnsureSuccessStatusCode();
            return await RequestTokenAsync(browser);
        }

        private static async Task<string> RequestTokenAsync(HttpClient browser)
        {
            JsonElement session = await browser.GetFromJsonAsync<JsonElement>("/api/auth/session");
            return session.GetProperty("requestToken").GetString()!;
        }

        private static async Task<HttpResponseMessage> ChangeAsync(HttpClient client, HttpMethod method, string path, string csrf, object? body = null)
        {
            using HttpRequestMessage request = new(method, path);
            request.Headers.Add("X-CSRF-Token", csrf);
            if (body is not null)
            {
                request.Content = JsonContent.Create(body);
            }
            return await client.SendAsync(request);
        }

        private static Task<JsonElement> ReadAsync(HttpResponseMessage response) => response.Content.ReadFromJsonAsync<JsonElement>();

        private static async Task<JsonElement> ReadRpcAsync(HttpResponseMessage response)
        {
            if (response.Content.Headers.ContentType?.MediaType != "text/event-stream")
            {
                return await ReadAsync(response);
            }
            await using Stream stream = await response.Content.ReadAsStreamAsync();
            await foreach (SseItem<string> message in SseParser.Create(stream).EnumerateAsync())
            {
                if (!string.IsNullOrEmpty(message.Data))
                {
                    return JsonSerializer.Deserialize<JsonElement>(message.Data);
                }
            }
            throw new InvalidOperationException("The MCP response contained no JSON-RPC message.");
        }
    }
}
