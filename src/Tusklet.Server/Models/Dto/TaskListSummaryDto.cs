// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Models.Dto;

namespace Tusklet.Server.Models.Dto
{
    public class TaskListSummaryDto : BaseDto<Guid>
    {
        public required string Name { get; init; }
        public TaskListIcon? Icon { get; init; }
        public int? Color { get; init; }
        public bool IsMember { get; init; }
        public bool IsShared { get; init; }
        public int TaskCount { get; init; }
        public int OpenTaskCount { get; init; }
    }
}
