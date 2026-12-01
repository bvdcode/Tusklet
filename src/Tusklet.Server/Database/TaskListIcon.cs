// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using System.Text.Json.Serialization;

namespace Tusklet.Server.Database
{
    [JsonConverter(typeof(JsonStringEnumConverter<TaskListIcon>))]
    public enum TaskListIcon : short
    {
        Home = 1,
        Work = 2,
        Shopping = 3,
        Travel = 4,
        Fitness = 5,
        Study = 6,
        Ideas = 7,
        Calendar = 8,
        Tools = 9,
        Heart = 10,
        Finance = 11,
        Code = 12,
    }
}
