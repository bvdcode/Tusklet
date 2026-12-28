// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Net.Mime;
using System.Text.Json;

namespace Tusklet.Tests
{
    internal class UnsetTimestampGuard : DelegatingHandler
    {
        private static readonly string UnsetTimestamp = JsonSerializer.Serialize(default(DateTime));

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            HttpResponseMessage response = await base.SendAsync(request, cancellationToken);
            if (response.Content.Headers.ContentType?.MediaType == MediaTypeNames.Application.Json)
            {
                string body = await response.Content.ReadAsStringAsync(cancellationToken);
                if (body.Contains(UnsetTimestamp, StringComparison.Ordinal))
                {
                    throw new InvalidOperationException($"{request.Method} {request.RequestUri?.AbsolutePath} returned an unset timestamp.");
                }
            }
            return response;
        }
    }
}
