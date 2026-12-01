// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Tusklet.Server.Models.Requests
{
    public record TaskListIconInput(
        [property: JsonRequired]
        [EnumDataType(typeof(TaskListIcon))]
        TaskListIcon? Icon);
}
