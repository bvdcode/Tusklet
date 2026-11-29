// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.ComponentModel.DataAnnotations;

namespace Tusklet.Server.Models.Requests
{
    public record TaskStepTitleInput(
        [Required, StringLength(255), RegularExpression(@"[^\x00]+")] string Title);
}
