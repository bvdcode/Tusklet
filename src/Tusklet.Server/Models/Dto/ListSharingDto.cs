// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

namespace Tusklet.Server.Models.Dto
{
    public record ListSharingDto(List<ListMemberDto> Members, List<Guid> PendingInvitations);
}
