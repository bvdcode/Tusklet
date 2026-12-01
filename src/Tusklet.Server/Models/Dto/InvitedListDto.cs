// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Models.Dto;

namespace Tusklet.Server.Models.Dto
{
    public class InvitedListDto : BaseDto<Guid>
    {
        public required string Name { get; init; }
        public required string Owner { get; init; }
        public bool Joined { get; init; }
    }
}
