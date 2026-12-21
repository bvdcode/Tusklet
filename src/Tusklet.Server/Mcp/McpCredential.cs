// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Tusklet.Server.Mcp
{
    internal record McpCredential(Guid UserId, Guid SessionId, Guid Revision, string Client, string Resource,
        Guid? RefreshId, string Scope = McpRoutes.Scope);
}
