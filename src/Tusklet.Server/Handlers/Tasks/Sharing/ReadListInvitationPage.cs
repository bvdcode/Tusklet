// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using EasyExtensions.Mediator.Contracts;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using System.Text.Encodings.Web;

namespace Tusklet.Server.Handlers.Tasks.Sharing
{
    internal record ReadListInvitationPage(string Token, string PageUrl, string ImagesUrl) : IRequest<string?>;

    internal class ReadListInvitationPageHandler(TuskletDbContext db, TimeProvider clock, IWebHostEnvironment environment)
        : IRequestHandler<ReadListInvitationPage, string?>
    {
        public async Task<string?> Handle(ReadListInvitationPage request, CancellationToken ct)
        {
            IFileInfo file = environment.WebRootFileProvider.GetFileInfo("index.html");
            if (!file.Exists)
            {
                return null;
            }

            using StreamReader reader = new(file.CreateReadStream());
            string document = await reader.ReadToEndAsync(ct);
            string hash = InvitationToken.Hash(request.Token);
            DateTime now = clock.GetUtcNow().UtcDateTime;
            var list = await db.TaskListInvitations.Where(invite => invite.TokenHash == hash && invite.ExpiresAt > now)
                .Select(invite => new { invite.TaskList.Name, invite.TaskList.Icon })
                .SingleOrDefaultAsync(ct);
            if (list is null)
            {
                return document;
            }

            string title = HtmlEncoder.Default.Encode(list.Name);
            string page = HtmlEncoder.Default.Encode(request.PageUrl);
            string icon = list.Icon?.ToString() ?? "Tusklet";
            string image = HtmlEncoder.Default.Encode($"{request.ImagesUrl}/{icon}.png");
            string metadata = $"""
                <meta property="og:type" content="website" />
                <meta property="og:site_name" content="Tusklet" />
                <meta property="og:title" content="{title}" />
                <meta property="og:url" content="{page}" />
                <meta property="og:image" content="{image}" />
                <meta property="og:image:type" content="image/png" />
                <meta property="og:image:width" content="1200" />
                <meta property="og:image:height" content="630" />
                <meta property="og:image:alt" content="{title}" />
                <meta name="twitter:card" content="summary_large_image" />
                </head>
                """;
            return document.Replace("</head>", metadata, StringComparison.Ordinal);
        }
    }
}
