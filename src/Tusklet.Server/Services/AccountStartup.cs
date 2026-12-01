// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Auth;
using Tusklet.Server.Proxy;

namespace Tusklet.Server.Services
{
    internal class AccountStartup(IServiceScopeFactory scopes, OpenIdOptions openId, TrustedProxyOptions proxy,
        IConfiguration configuration, DemoMode demo) : IHostedService
    {
        public async Task StartAsync(CancellationToken ct)
        {
            await using AsyncServiceScope scope = scopes.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            await db.Database.MigrateAsync(ct);

            if (demo.Enabled && await db.Users.AnyAsync(user => user.IsAdmin, ct))
            {
                throw new InvalidOperationException("Demo mode requires a separate PostgreSQL database without administrator accounts.");
            }

            OpenIdProvider? provider = await db.OpenIdProviders.AsNoTracking().SingleOrDefaultAsync(ct);
            openId.Refresh(provider);

            TrustedProxySetting? trustedProxy = await db.TrustedProxySettings.AsNoTracking().SingleOrDefaultAsync(ct);
            proxy.Refresh(trustedProxy is null ? configuration["TUSKLET_TRUSTED_PROXY_NETWORK"] : trustedProxy.Network);
        }

        public Task StopAsync(CancellationToken cancellationToken)
        {
            return Task.CompletedTask;
        }
    }
}
