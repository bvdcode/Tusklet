// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using System.Security.Claims;
using Tusklet.Server.Handlers.Auth;
using Tusklet.Server.Handlers.Notifications;
using Tusklet.Server.Notifications;

namespace Tusklet.Server.Auth
{
    internal static class Session
    {
        public const string Scheme = CookieAuthenticationDefaults.AuthenticationScheme;
        public const string AdminRole = "Admin";
        public const string SessionIdClaim = "sid";

        public static Guid? GetUserId(ClaimsPrincipal principal)
        {
            return Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out Guid id)
                ? id
                : null;
        }

        public static async Task SignInAsync(HttpContext http, User user, string? timeZone)
        {
            List<Claim> claims =
            [
                new(ClaimTypes.NameIdentifier, user.Id.ToString()),
                new(ClaimTypes.Name, user.Username),
                new(SessionIdClaim, Guid.NewGuid().ToString("N")),
            ];
            if (user.IsAdmin)
            {
                claims.Add(new(ClaimTypes.Role, AdminRole));
            }
            ClaimsPrincipal principal = new(new ClaimsIdentity(claims, Scheme));
            IMediator mediator = http.RequestServices.GetRequiredService<IMediator>();
            if (timeZone is not null && user.Preferences?.ContainsKey("timeZone") != true)
            {
                await mediator.Send(new UpdateUserPreference(user.Id, "timeZone", timeZone, OnlyIfMissing: true), http.RequestAborted);
            }
            if (PushDeviceCookie.Read(http) is Guid deviceId)
            {
                if (await mediator.Send(new RemovePushDevice(deviceId, user.Id, PreviousAccount: true), http.RequestAborted) > 0)
                {
                    PushDeviceCookie.Clear(http);
                }
            }
            await http.SignInAsync(Scheme, principal, new AuthenticationProperties { IsPersistent = true });
            SignInNotifications.AfterResponse(http, user);
        }
    }
}
