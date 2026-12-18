// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using NUnit.Framework;
using System.Net;

namespace Tusklet.Tests
{
    public class RoutingTests
    {
        [Test]
        public async Task MissingApiRoute_ReturnsNotFound()
        {
            await using TuskletFactory factory = new();
            using HttpClient client = factory.CreateClient();
            using HttpResponseMessage response = await client.GetAsync("/api/missing");

            Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.NotFound));
        }
    }
}
