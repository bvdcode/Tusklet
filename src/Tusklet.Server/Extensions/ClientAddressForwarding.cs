// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Tusklet.Server.Proxy;

namespace Tusklet.Server.Extensions
{
    internal static class ClientAddressForwarding
    {
        public static IServiceCollection AddClientAddressForwarding(this IServiceCollection services)
        {
            return services.AddSingleton<TrustedProxyOptions>();
        }

        public static IApplicationBuilder UseClientAddressForwarding(this IApplicationBuilder app)
        {
            return app.UseMiddleware<TrustedProxyMiddleware>();
        }
    }
}
