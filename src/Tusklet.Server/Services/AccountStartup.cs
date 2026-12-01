// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.EntityFrameworkCore;
using Tusklet.Server.Auth;
using Tusklet.Server.Proxy;

namespace Tusklet.Server.Services
{
    internal class AccountStartup(IServiceScopeFactory scopes, OpenIdOptions openId, TrustedProxyOptions proxy,
        IConfiguration configuration) : IHostedService
    {
        public async Task StartAsync(CancellationToken ct)
        {
            await using AsyncServiceScope scope = scopes.CreateAsyncScope();
            TuskletDbContext db = scope.ServiceProvider.GetRequiredService<TuskletDbContext>();
            await db.Database.MigrateAsync(ct);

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
