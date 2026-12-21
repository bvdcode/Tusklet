// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator.Contracts;

namespace Tusklet.Server.Handlers.Tasks
{
    internal record SetTaskStepCompletion(Guid OwnerId, Guid TaskId, Guid StepId, bool IsCompleted) : IRequest<(bool TaskCompleted, bool TaskReopened)?>;
}
