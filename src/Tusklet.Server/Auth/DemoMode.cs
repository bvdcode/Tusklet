// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Tusklet.Server.Auth
{
    internal class DemoMode(IConfiguration configuration)
    {
        public bool Enabled { get; } = configuration.GetValue("TUSKLET_DEMO_MODE", false);
    }
}
