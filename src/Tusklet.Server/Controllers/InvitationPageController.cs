// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http.Extensions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Tusklet.Server.Extensions;
using Tusklet.Server.Handlers.Tasks.Sharing;

namespace Tusklet.Server.Controllers
{
    [AllowAnonymous]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public class InvitationPageController(IMediator mediator) : ControllerBase
    {
        [HttpGet("/invite/" + InvitationToken.RouteParameter)]
        [EnableRateLimiting(AccountsRegistration.InvitationPageRateLimit)]
        public async Task<IActionResult> ReadAsync(string token, CancellationToken ct)
        {
            Response.Headers["X-Robots-Tag"] = "noindex, nofollow";
            Response.Headers["Referrer-Policy"] = "no-referrer";
            string pageUrl = UriHelper.BuildAbsolute(Request.Scheme, Request.Host, Request.PathBase, Request.Path);
            string imagesUrl = UriHelper.BuildAbsolute(Request.Scheme, Request.Host, Request.PathBase, "/list-previews");
            string? document = await mediator.Send(new ReadListInvitationPage(token, pageUrl, imagesUrl), ct);
            return document is null ? NotFound() : Content(document, "text/html; charset=utf-8");
        }
    }
}
