// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Net;
using System.Threading.Channels;

namespace Tusklet.Tests
{
    internal class TestPushService(bool taskReminder = false) : HttpMessageHandler
    {
        public Channel<HttpStatusCode> Responses { get; } = Channel.CreateUnbounded<HttpStatusCode>();
        public Channel<bool> Requests { get; } = Channel.CreateUnbounded<bool>();

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            byte[] payload = await request.Content!.ReadAsByteArrayAsync(ct);
            bool valid = request.Headers.Authorization?.Scheme == "vapid"
                && request.Headers.TryGetValues("TTL", out IEnumerable<string>? values)
                && int.TryParse(values.Single(), out int ttl) && ttl is > 86300 and <= 86400
                && request.Headers.TryGetValues("Topic", out IEnumerable<string>? topics)
                && (taskReminder ? Guid.TryParseExact(topics.Single(), "N", out _) : topics.Single() == "sign-in")
                && request.Content.Headers.ContentEncoding.Contains("aes128gcm") && payload.Length > 80;
            await Requests.Writer.WriteAsync(valid, ct);
            HttpStatusCode response = await Responses.Reader.ReadAsync(ct);
            return new HttpResponseMessage(response);
        }
    }
}
