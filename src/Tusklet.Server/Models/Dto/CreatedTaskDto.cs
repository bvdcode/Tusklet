// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Models.Dto;

namespace Tusklet.Server.Models.Dto
{
    public class CreatedTaskDto : BaseDto<Guid>
    {
        public required string Title { get; init; }
        public required Guid ListId { get; init; }
        public required string ListName { get; init; }
        public required string Url { get; init; }
    }
}
