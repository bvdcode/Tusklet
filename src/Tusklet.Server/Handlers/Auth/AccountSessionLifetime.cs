// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Tusklet.Server.Handlers.Auth
{
    internal static class AccountSessionLifetime
    {
        public static void End(this AccountSession session, DateTime now)
        {
            session.EndedAt ??= now;
            session.McpRefreshTokenId = null;
        }
    }
}
