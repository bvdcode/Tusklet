// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using NUnit.Framework;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Tusklet.Server;
using Tusklet.Server.Models.Dto;

namespace Tusklet.Tests
{
    public partial class AccountTests
    {
        [Test]
        public async Task InvitationPageProvidesPublicMetadataAndKeepsTheAppShell()
        {
            DirectoryInfo webRoot = Directory.CreateTempSubdirectory("tusklet-invitation-page-");
            try
            {
                const string shell = """<!doctype html><html><head><title>Tusklet</title></head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>""";
                await File.WriteAllTextAsync(Path.Combine(webRoot.FullName, "index.html"), shell);
                await using TuskletFactory factory = new();
                await using WebApplicationFactory<Program> demo = EnableDemoMode(factory);
                await using WebApplicationFactory<Program> app = demo.WithWebHostBuilder(builder => builder.UseWebRoot(webRoot.FullName));
                using HttpClient owner = factory.CreateBrowser(app);
                using HttpClient anonymous = factory.CreateBrowser(app);
                JsonElement session = await DemoAccountAsync(owner, "owner");
                using HttpResponseMessage created = await SendAsync(owner, session, HttpMethod.Post, "/api/tasks/lists",
                    new { name = "Weekend & \"plans\" <pets>" });
                TaskListSummaryDto list = (await created.Content.ReadFromJsonAsync<TaskListSummaryDto>())!;
                string listUrl = $"/api/tasks/lists/{list.Id}";
                using HttpResponseMessage icon = await SendAsync(owner, session, HttpMethod.Put, $"{listUrl}/icon", new { icon = "Dog" });
                icon.EnsureSuccessStatusCode();
                using HttpResponseMessage invited = await SendAsync(owner, session, HttpMethod.Post, $"{listUrl}/invitations");
                CreatedInvitationDto invite = (await invited.Content.ReadFromJsonAsync<CreatedInvitationDto>())!;
                string invitePath = $"/invite/{invite.Token}";

                using HttpResponseMessage preview = await anonymous.GetAsync(invitePath);
                string html = await preview.Content.ReadAsStringAsync();
                using (Assert.EnterMultipleScope())
                {
                    Assert.That(preview.StatusCode, Is.EqualTo(HttpStatusCode.OK));
                    Assert.That(preview.Content.Headers.ContentType?.MediaType, Is.EqualTo("text/html"));
                    Assert.That(preview.Headers.CacheControl?.NoStore, Is.True);
                    Assert.That(html, Does.Contain("property=\"og:title\" content=\"Weekend &amp; &quot;plans&quot; &lt;pets&gt;\""));
                    Assert.That(html, Does.Contain("property=\"og:image\" content=\"https://tusklet.test/list-previews/Dog.png\""));
                    Assert.That(html, Does.Contain($"property=\"og:url\" content=\"https://tusklet.test{invitePath}\""));
                    Assert.That(html, Does.Contain("""<script type="module" src="/assets/app.js"></script>"""));
                }

                using HttpResponseMessage revoke = await SendAsync(owner, session, HttpMethod.Delete, $"{listUrl}/invitations");
                revoke.EnsureSuccessStatusCode();
                Assert.That(await anonymous.GetStringAsync(invitePath), Is.EqualTo(shell));
            }
            finally
            {
                webRoot.Delete(recursive: true);
            }
        }
    }
}
