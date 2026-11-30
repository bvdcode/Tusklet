// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using Microsoft.AspNetCore.HttpOverrides;

namespace Tusklet.Server.Extensions
{
    internal static class ClientAddressForwarding
    {
        public static IServiceCollection AddClientAddressForwarding(this IServiceCollection services, IConfiguration configuration)
        {
            string? configured = configuration["TUSKLET_TRUSTED_PROXY_NETWORK"];
            if (!string.IsNullOrWhiteSpace(configured))
            {
                System.Net.IPNetwork network = System.Net.IPNetwork.Parse(configured);
                services.Configure<ForwardedHeadersOptions>(options =>
                {
                    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor;
                    options.KnownIPNetworks.Add(network);
                });
            }
            return services;
        }
    }
}
