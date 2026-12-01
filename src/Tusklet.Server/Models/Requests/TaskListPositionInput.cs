// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Tusklet.Server.Models.Requests
{
    public record TaskListPositionInput(Guid TargetId, bool Before);
}
