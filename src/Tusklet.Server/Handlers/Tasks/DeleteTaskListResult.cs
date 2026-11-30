// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Tusklet.Server.Handlers.Tasks
{
    internal enum DeleteTaskListResult
    {
        Deleted,
        NotFound,
        DestinationRequired,
    }
}
