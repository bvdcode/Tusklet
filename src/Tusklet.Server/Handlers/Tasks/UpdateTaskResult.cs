// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Tusklet.Server.Handlers.Tasks
{
    internal enum UpdateTaskResult
    {
        Updated,
        NotFound,
        ListChanged,
        Inactive,
    }
}
